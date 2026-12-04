from io import BytesIO
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from docx import Document
from PIL import Image
from pptx import Presentation
from pptx.util import Inches
from rest_framework.test import APIClient
from unittest.mock import patch
from .materials import extract_course_text, retrieve_course_context
from .models import Course, CourseMaterial, Enrollment

User = get_user_model()


@pytest.mark.django_db
def test_teacher_can_create_course():
    teacher = User.objects.create_user(email="t@test.com", password="Str0ngPass!", role="teacher")
    client = APIClient(); client.force_authenticate(teacher)
    r = client.post("/api/courses/", {"title": "Maths", "description": ""})
    assert r.status_code == 201
    assert Course.objects.filter(teacher=teacher).count() == 1


@pytest.mark.django_db
def test_admin_can_assign_course_to_teacher():
    admin = User.objects.create_user(email="admin@test.com", password="Str0ngPass!", role="admin")
    teacher = User.objects.create_user(email="assigned@test.com", password="Str0ngPass!", role="teacher")
    client = APIClient(); client.force_authenticate(admin)

    response = client.post("/api/courses/", {
        "title": "Assigned course",
        "teacher": teacher.id,
    }, format="json")

    assert response.status_code == 201
    assert Course.objects.get(pk=response.data["id"]).teacher == teacher


@pytest.mark.django_db
def test_student_cannot_create_course():
    student = User.objects.create_user(email="s@test.com", password="Str0ngPass!", role="student")
    client = APIClient(); client.force_authenticate(student)
    r = client.post("/api/courses/", {"title": "X"})
    assert r.status_code == 403


@pytest.mark.django_db
def test_student_cannot_update_or_delete_enrolled_course():
    teacher = User.objects.create_user(email="t2@test.com", password="Str0ngPass!", role="teacher")
    student = User.objects.create_user(email="s2@test.com", password="Str0ngPass!", role="student")
    course = Course.objects.create(title="Maths", teacher=teacher)
    Enrollment.objects.create(course=course, student=student)
    client = APIClient(); client.force_authenticate(student)

    update = client.patch(f"/api/courses/{course.id}/", {"title": "Changed"})
    delete = client.delete(f"/api/courses/{course.id}/")

    assert update.status_code == 403
    assert delete.status_code == 403
    course.refresh_from_db()
    assert course.title == "Maths"


@pytest.mark.django_db
def test_teacher_cannot_reassign_course():
    owner = User.objects.create_user(email="owner-course@test.com", password="Str0ngPass!", role="teacher")
    other_teacher = User.objects.create_user(email="other-course@test.com", password="Str0ngPass!", role="teacher")
    course = Course.objects.create(title="Maths", teacher=owner)
    client = APIClient(); client.force_authenticate(owner)

    response = client.patch(
        f"/api/courses/{course.id}/",
        {"teacher": other_teacher.id},
        format="json",
    )

    assert response.status_code == 403
    course.refresh_from_db()
    assert course.teacher == owner


@pytest.mark.django_db
def test_course_owner_can_remove_enrollment():
    teacher = User.objects.create_user(email="t3@test.com", password="Str0ngPass!", role="teacher")
    student = User.objects.create_user(email="s3@test.com", password="Str0ngPass!", role="student")
    course = Course.objects.create(title="Maths", teacher=teacher)
    enrollment = Enrollment.objects.create(course=course, student=student)
    client = APIClient(); client.force_authenticate(teacher)

    response = client.delete(
        f"/api/courses/{course.id}/enrollments/{enrollment.id}/"
    )

    assert response.status_code == 204
    assert not Enrollment.objects.filter(pk=enrollment.id).exists()


@pytest.mark.django_db
def test_student_cannot_remove_enrollment():
    teacher = User.objects.create_user(email="t4@test.com", password="Str0ngPass!", role="teacher")
    student = User.objects.create_user(email="s4@test.com", password="Str0ngPass!", role="student")
    course = Course.objects.create(title="Maths", teacher=teacher)
    enrollment = Enrollment.objects.create(course=course, student=student)
    client = APIClient(); client.force_authenticate(student)

    response = client.delete(
        f"/api/courses/{course.id}/enrollments/{enrollment.id}/"
    )

    assert response.status_code == 403
    assert Enrollment.objects.filter(pk=enrollment.id).exists()


@pytest.mark.django_db
def test_course_owner_can_upload_text_support_and_use_it_as_ai_context():
    teacher = User.objects.create_user(email="material-owner@test.com", password="Str0ngPass!", role="teacher")
    course = Course.objects.create(title="Biologie", teacher=teacher)
    client = APIClient()
    client.force_authenticate(teacher)
    content = "Les cellules végétales réalisent la photosynthèse grâce à la chlorophylle."

    response = client.post(
        f"/api/courses/{course.id}/materials/",
        {"file": SimpleUploadedFile("cours.txt", content.encode("utf-8"))},
        format="multipart",
    )

    assert response.status_code == 201, response.data
    material = CourseMaterial.objects.get(course=course)
    assert material.extracted_text == content
    assert material.uploaded_by == teacher
    context, sources = retrieve_course_context(course, "photosynthèse chlorophylle")
    assert "photosynthèse" in context
    assert sources == ["cours.txt"]


@pytest.mark.django_db
def test_student_cannot_access_or_upload_course_materials():
    teacher = User.objects.create_user(email="material-owner2@test.com", password="Str0ngPass!", role="teacher")
    student = User.objects.create_user(email="material-student@test.com", password="Str0ngPass!", role="student")
    course = Course.objects.create(title="Biologie", teacher=teacher)
    client = APIClient()
    client.force_authenticate(student)

    listing = client.get(f"/api/courses/{course.id}/materials/")
    upload = client.post(
        f"/api/courses/{course.id}/materials/",
        {"file": SimpleUploadedFile("cours.txt", b"Contenu du cours")},
        format="multipart",
    )

    assert listing.status_code == 403
    assert upload.status_code == 403


@pytest.mark.django_db
def test_course_material_upload_rejects_unsupported_file_type():
    teacher = User.objects.create_user(email="material-owner3@test.com", password="Str0ngPass!", role="teacher")
    course = Course.objects.create(title="Biologie", teacher=teacher)
    client = APIClient()
    client.force_authenticate(teacher)

    response = client.post(
        f"/api/courses/{course.id}/materials/",
        {"file": SimpleUploadedFile("cours.exe", b"not a course")},
        format="multipart",
    )

    assert response.status_code == 400
    assert not CourseMaterial.objects.filter(course=course).exists()


@pytest.mark.parametrize("extension", ["docx", "pptx"])
def test_extracts_text_from_office_course_materials(extension):
    buffer = BytesIO()
    if extension == "docx":
        document = Document()
        document.add_paragraph("La respiration cellulaire produit de l’énergie.")
        document.save(buffer)
    else:
        presentation = Presentation()
        slide = presentation.slides.add_slide(presentation.slide_layouts[6])
        text_box = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(5), Inches(1))
        text_box.text = "La respiration cellulaire produit de l’énergie."
        presentation.save(buffer)
    buffer.seek(0)

    text = extract_course_text(SimpleUploadedFile(f"cours.{extension}", buffer.read()))

    assert "respiration cellulaire" in text


def test_extracts_text_from_image_using_french_and_english_ocr():
    buffer = BytesIO()
    Image.new("RGB", (10, 10), color="white").save(buffer, format="PNG")

    with patch("courses.materials.pytesseract.image_to_string", return_value="Texte OCR") as ocr:
        text = extract_course_text(SimpleUploadedFile("cours.png", buffer.getvalue()))

    assert text == "Texte OCR"
    assert ocr.call_args.kwargs["lang"] == "fra+eng"
