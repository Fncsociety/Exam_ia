import json
import pytest
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch
from django.core.exceptions import ImproperlyConfigured
from django.utils import timezone
from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APIClient

from courses.models import Course, CourseMaterial, Enrollment
from exams.models import Exam, Question, QuestionOption, ExamAttempt, Answer
from .models import FinalGrade
from ai.base import AIProviderError
from ai.factory import get_provider

User = get_user_model()


@pytest.fixture
def setup(db):
    teacher = User.objects.create_user(email="t@x.com", password="p", role="teacher")
    student = User.objects.create_user(email="s@x.com", password="p", role="student")
    course = Course.objects.create(title="C", teacher=teacher)
    Enrollment.objects.create(course=course, student=student)
    now = timezone.now()
    exam = Exam.objects.create(course=course, title="E", duration_minutes=60,
        opens_at=now - timedelta(minutes=5), closes_at=now + timedelta(hours=1),
        status=Exam.Status.PUBLISHED)
    q = Question.objects.create(exam=exam, prompt="Q", type=Question.Type.MCQ_SINGLE, points=2)
    good = QuestionOption.objects.create(question=q, text="A", is_correct=True)
    bad = QuestionOption.objects.create(question=q, text="B", is_correct=False)
    qt = Question.objects.create(exam=exam, prompt="Expliquez", type=Question.Type.TEXT,
                                  points=5, rubric="Cohérence et précision.")
    attempt = ExamAttempt.objects.create(exam=exam, student=student)
    Answer.objects.create(attempt=attempt, question=q, selected_option_ids=[good.id])
    Answer.objects.create(attempt=attempt, question=qt, text_answer="Une réponse.")
    attempt.status = ExamAttempt.Status.SUBMITTED
    attempt.submitted_at = now
    attempt.save()
    return teacher, student, attempt


@pytest.mark.django_db
@override_settings(AI_PROVIDER="fake", DEBUG=True)
def test_grade_attempt_uses_fake_ai_and_teacher_validates(setup):
    teacher, student, attempt = setup
    CourseMaterial.objects.create(
        course=attempt.exam.course,
        filename="cours.txt",
        file_type="txt",
        file_size=64,
        extracted_text="Expliquez une réponse précise avec les notions du cours.",
        uploaded_by=teacher,
    )
    client = APIClient(); client.force_authenticate(teacher)

    r = client.post(f"/api/attempts/{attempt.id}/grade/")
    assert r.status_code == 200, r.data

    r = client.get(f"/api/attempts/{attempt.id}/correction/")
    assert r.status_code == 200
    rows = r.data["rows"]
    assert len(rows) == 2
    text_row = next(row for row in rows if row["question_type"] == "text")
    assert text_row["ai_sources"] == ["cours.txt"]
    # QCM => score proposé 2
    mcq_row = next(r for r in rows if r["question_type"] == "mcq_single")
    assert Decimal(str(mcq_row["ai_score"])) == Decimal("2")

    # L'enseignant valide chaque note
    for row in rows:
        r = client.post(f"/api/answers/{row['answer_id']}/finalize/",
                        {"score": row["ai_score"], "comment": ""}, format="json")
        assert r.status_code == 200, r.data

    r = client.get(f"/api/attempts/{attempt.id}/summary/")
    assert r.status_code == 200
    assert r.data["corrected"] is True


@pytest.mark.django_db
@override_settings(AI_PROVIDER="fake", DEBUG=False)
def test_fake_grading_provider_is_rejected_outside_debug():
    with pytest.raises(ImproperlyConfigured, match="réservé au développement"):
        get_provider()


@override_settings(
    OLLAMA_BASE_URL="http://host.docker.internal:11434/v1",
    OLLAMA_MODEL="qwen2.5:3b",
)
def test_ollama_provider_receives_course_context_and_validates_score():
    from ai.ollama_provider import OllamaProvider

    completion = {
        "message": {
            "content": '{"score": 4, "justification": "Correct", "confidence": 0.8, "uncertainties": ""}'
        }
    }
    with patch("ai.ollama_provider.build_opener") as build_opener:
        response = build_opener.return_value.open.return_value.__enter__.return_value
        response.read.return_value = json.dumps(completion).encode("utf-8")
        result = OllamaProvider().evaluate(
            prompt="Définir la photosynthèse",
            rubric="Mentionner la chlorophylle",
            max_points=5,
            student_answer="Elle utilise la chlorophylle.",
            course_context="[Support : bio.txt]\nLa chlorophylle absorbe la lumière.",
        )

    request = build_opener.return_value.open.call_args.args[0]
    sent_payload = json.loads(request.data)
    assert result.provider == "ollama"
    assert request.full_url == "http://host.docker.internal:11434/api/chat"
    assert "bio.txt" in str(sent_payload["messages"])
    assert result.score == 4


@override_settings(
    OLLAMA_BASE_URL="http://host.docker.internal:11434/v1",
    OLLAMA_MODEL="qwen2.5:3b",
)
def test_ollama_provider_rejects_scores_outside_question_maximum():
    from ai.ollama_provider import OllamaProvider

    completion = {
        "message": {
            "content": '{"score": 9, "justification": "invalid", "confidence": 0.8, "uncertainties": ""}'
        }
    }
    with patch("ai.ollama_provider.build_opener") as build_opener:
        response = build_opener.return_value.open.return_value.__enter__.return_value
        response.read.return_value = json.dumps(completion).encode("utf-8")
        with pytest.raises(AIProviderError, match="hors limites"):
            OllamaProvider().evaluate(
                prompt="Question", rubric="", max_points=5, student_answer="Réponse"
            )


@pytest.mark.django_db
@override_settings(AI_PROVIDER="ollama")
def test_unavailable_local_ai_is_returned_as_service_unavailable(setup):
    teacher, _, attempt = setup
    client = APIClient()
    client.force_authenticate(teacher)
    with patch("grading.services.get_provider") as get_provider_mock:
        get_provider_mock.return_value.evaluate.side_effect = AIProviderError(
            "Ollama est indisponible."
        )
        response = client.post(f"/api/attempts/{attempt.id}/grade/")

    assert response.status_code == 503
    assert "Ollama est indisponible" in response.data["detail"]


@pytest.mark.django_db
def test_student_cannot_grade(setup):
    _, student, attempt = setup
    client = APIClient(); client.force_authenticate(student)
    r = client.post(f"/api/attempts/{attempt.id}/grade/")
    assert r.status_code == 403
