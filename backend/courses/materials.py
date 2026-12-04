import math
import re
import zipfile
from collections import Counter
from io import BytesIO
from pathlib import PurePosixPath

from docx.opc.exceptions import PackageNotFoundError as DocxPackageNotFoundError
from lxml.etree import XMLSyntaxError
from PIL import Image, UnidentifiedImageError
import pypdfium2
import pytesseract
from docx import Document
from pptx import Presentation
from pptx.exc import PackageNotFoundError as PptxPackageNotFoundError
from pypdf import PdfReader
from pypdf.errors import PdfReadError


MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_EXTRACTED_CHARACTERS = 2_000_000
MAX_PDF_PAGES = 200
SUPPORTED_EXTENSIONS = {
    ".pdf", ".docx", ".pptx", ".txt",
    ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp",
}


class CourseMaterialError(Exception):
    pass


def safe_filename(name):
    return PurePosixPath(name.replace("\\", "/")).name[:255]


def _validate_office_archive(data):
    with zipfile.ZipFile(BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 2000 or sum(entry.file_size for entry in entries) > 50 * 1024 * 1024:
            raise CourseMaterialError("Le document Office est trop volumineux une fois décompressé.")
        if "[Content_Types].xml" not in archive.namelist():
            raise CourseMaterialError("Le document Office est invalide.")


def _ocr_image(image):
    if image.width * image.height > 30_000_000:
        raise CourseMaterialError("L’image est trop grande pour être traitée.")
    try:
        return pytesseract.image_to_string(image, lang="fra+eng")
    except pytesseract.TesseractNotFoundError as exc:
        raise CourseMaterialError(
            "Le moteur OCR Tesseract n’est pas installé sur le serveur."
        ) from exc
    except pytesseract.TesseractError as exc:
        raise CourseMaterialError("L’OCR de l’image a échoué.") from exc


def extract_course_text(upload):
    if upload.size > MAX_FILE_SIZE:
        raise CourseMaterialError("La taille maximale d’un document est de 20 Mo.")

    filename = safe_filename(upload.name)
    extension = PurePosixPath(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise CourseMaterialError("Format non pris en charge.")

    data = upload.read()
    if not data:
        raise CourseMaterialError("Le fichier est vide.")

    try:
        if extension == ".txt":
            text = data.decode("utf-8-sig")
        elif extension == ".pdf":
            reader = PdfReader(BytesIO(data), strict=False)
            if len(reader.pages) > MAX_PDF_PAGES:
                raise CourseMaterialError("Un PDF ne peut pas dépasser 200 pages.")

            page_texts = []
            pdfium_document = None
            for index, page in enumerate(reader.pages):
                page_text = page.extract_text() or ""
                if not page_text.strip():
                    if pdfium_document is None:
                        pdfium_document = pypdfium2.PdfDocument(data)
                    image = pdfium_document[index].render(scale=1.5).to_pil()
                    page_text = _ocr_image(image)
                page_texts.append(page_text)
            text = "\n".join(page_texts)
        elif extension == ".docx":
            _validate_office_archive(data)
            document = Document(BytesIO(data))
            sections = [paragraph.text for paragraph in document.paragraphs]
            sections.extend(
                cell.text
                for table in document.tables
                for row in table.rows
                for cell in row.cells
            )
            text = "\n".join(sections)
        elif extension == ".pptx":
            _validate_office_archive(data)
            presentation = Presentation(BytesIO(data))
            sections = []
            for slide in presentation.slides:
                for shape in slide.shapes:
                    if shape.has_text_frame:
                        sections.append(shape.text)
                    if shape.has_table:
                        sections.extend(
                            cell.text
                            for row in shape.table.rows
                            for cell in row.cells
                        )
            text = "\n".join(sections)
        else:
            with Image.open(BytesIO(data)) as image:
                image.load()
                text = _ocr_image(image)
    except CourseMaterialError:
        raise
    except UnicodeDecodeError as exc:
        raise CourseMaterialError("Le fichier texte doit être encodé en UTF-8.") from exc
    except (
        DocxPackageNotFoundError, PptxPackageNotFoundError, XMLSyntaxError,
        PdfReadError, UnidentifiedImageError, Image.DecompressionBombError,
        zipfile.BadZipFile, OSError, RuntimeError, ValueError,
    ) as exc:
        raise CourseMaterialError("Le fichier est illisible ou endommagé.") from exc

    text = text.strip()
    if not text:
        raise CourseMaterialError("Aucun texte n’a pu être extrait du document.")
    if len(text) > MAX_EXTRACTED_CHARACTERS:
        raise CourseMaterialError("Le document contient trop de texte (maximum 2 millions de caractères).")
    return text


def _chunks(text, size=1200, overlap=200):
    step = size - overlap
    for start in range(0, len(text), step):
        chunk = text[start:start + size].strip()
        if chunk:
            yield chunk


def _tokens(text):
    return re.findall(r"[^\W_]{3,}", text.casefold(), flags=re.UNICODE)


def retrieve_course_context(course, query, max_chunks=4):
    documents = []
    for material in course.materials.all():
        for chunk in _chunks(material.extracted_text):
            tokens = _tokens(chunk)
            if tokens:
                documents.append((material.filename, chunk, tokens))

    if not documents:
        return "", []

    query_terms = set(_tokens(query))
    if not query_terms:
        return "", []

    document_frequencies = Counter()
    for _, _, tokens in documents:
        document_frequencies.update(set(tokens))

    average_length = sum(len(tokens) for _, _, tokens in documents) / len(documents)
    ranked = []
    for filename, chunk, tokens in documents:
        frequencies = Counter(tokens)
        score = 0.0
        for term in query_terms:
            frequency = frequencies[term]
            if not frequency:
                continue
            inverse_frequency = math.log(
                1 + (len(documents) - document_frequencies[term] + 0.5)
                / (document_frequencies[term] + 0.5)
            )
            denominator = frequency + 1.5 * (
                1 - 0.75 + 0.75 * len(tokens) / average_length
            )
            score += inverse_frequency * frequency * 2.5 / denominator
        if score:
            ranked.append((score, filename, chunk))

    ranked.sort(key=lambda result: result[0], reverse=True)
    selected = ranked[:max_chunks]
    context = "\n\n".join(
        f"[Support : {filename}]\n{chunk}" for _, filename, chunk in selected
    )
    sources = list(dict.fromkeys(filename for _, filename, _ in selected))
    return context, sources
