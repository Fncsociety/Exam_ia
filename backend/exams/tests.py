import pytest
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from datetime import timedelta
from unittest.mock import patch

from courses.models import Course, Enrollment
from .models import Exam, Question, QuestionOption, ExamAttempt, EventLog
from django.test import override_settings

User = get_user_model()


def make_exam(teacher, student):
    course = Course.objects.create(title="C", teacher=teacher)
    Enrollment.objects.create(course=course, student=student)
    now = timezone.now()
    exam = Exam.objects.create(
        course=course, title="E", duration_minutes=60,
        opens_at=now - timedelta(minutes=5), closes_at=now + timedelta(hours=1),
        status=Exam.Status.PUBLISHED,
    )
    q = Question.objects.create(exam=exam, prompt="2+2?", type=Question.Type.MCQ_SINGLE, points=1)
    QuestionOption.objects.create(question=q, text="4", is_correct=True)
    QuestionOption.objects.create(question=q, text="5", is_correct=False)
    return exam, q


@pytest.mark.django_db
def test_student_cannot_start_if_not_enrolled():
    teacher = User.objects.create_user(email="t@t.com", password="p", role="teacher")
    student = User.objects.create_user(email="s@t.com", password="p", role="student")
    course = Course.objects.create(title="C", teacher=teacher)
    now = timezone.now()
    exam = Exam.objects.create(course=course, title="E", duration_minutes=60,
        opens_at=now, closes_at=now + timedelta(hours=1),
        status=Exam.Status.PUBLISHED)
    client = APIClient(); client.force_authenticate(student)
    r = client.post(f"/api/exams/{exam.id}/start/")
    assert r.status_code == 403


@pytest.mark.django_db
def test_teacher_can_create_exam():
    teacher = User.objects.create_user(email="creator@test.com", password="p", role="teacher")
    course = Course.objects.create(title="C", teacher=teacher)
    now = timezone.now()
    client = APIClient(); client.force_authenticate(teacher)

    response = client.post("/api/exams/", {
        "course": course.id,
        "title": "Exam",
        "duration_minutes": 60,
        "opens_at": now.isoformat(),
        "closes_at": (now + timedelta(hours=1)).isoformat(),
    }, format="json")

    assert response.status_code == 201, response.data
    assert Exam.objects.filter(course=course, title="Exam").exists()


@pytest.mark.django_db
def test_teacher_cannot_create_exam_with_invalid_schedule():
    teacher = User.objects.create_user(email="invalid-time@test.com", password="p", role="teacher")
    course = Course.objects.create(title="C", teacher=teacher)
    now = timezone.now()
    client = APIClient(); client.force_authenticate(teacher)

    response = client.post("/api/exams/", {
        "course": course.id,
        "title": "Invalid",
        "duration_minutes": 60,
        "opens_at": now.isoformat(),
        "closes_at": (now - timedelta(minutes=1)).isoformat(),
    }, format="json")

    assert response.status_code == 400
    assert not Exam.objects.filter(title="Invalid").exists()


@pytest.mark.django_db
@override_settings(AI_PROVIDER="ollama")
def test_teacher_generates_questions_into_draft_exam():
    teacher = User.objects.create_user(email="ai-teacher@test.com", password="p", role="teacher")
    course = Course.objects.create(title="Biologie", description="La cellule et la photosynthèse", teacher=teacher)
    now = timezone.now()
    exam = Exam.objects.create(course=course, title="Biologie", duration_minutes=45,
                               opens_at=now, closes_at=now + timedelta(hours=1))
    payload = [{"prompt": "Quel rôle joue la chlorophylle ?", "type": "mcq_single", "points": 2,
                "order": 0, "rubric": "", "options": [
                    {"text": "Capter la lumière", "is_correct": True, "order": 0},
                    {"text": "Absorber les racines", "is_correct": False, "order": 1},
                ]}]
    client = APIClient(); client.force_authenticate(teacher)
    with patch("exams.views.get_provider") as provider:
        provider.return_value.generate_questions.return_value = payload
        response = client.post(f"/api/exams/{exam.id}/generate-questions/", {"count": 1, "type": "mcq_single", "points": 2}, format="json")
    assert response.status_code == 201, response.data
    assert exam.questions.count() == 1
    assert exam.status == Exam.Status.DRAFT
    assert response.data[0]["options"][0]["is_correct"] is True


@pytest.mark.django_db
def test_teacher_must_mark_correct_mcq_option():
    teacher = User.objects.create_user(email="options@test.com", password="p", role="teacher")
    student = User.objects.create_user(email="options-student@test.com", password="p", role="student")
    exam, _ = make_exam(teacher, student)
    client = APIClient(); client.force_authenticate(teacher)

    response = client.post(f"/api/exams/{exam.id}/questions/", {
        "prompt": "Choose",
        "type": "mcq_single",
        "points": 1,
        "options": [
            {"text": "A", "is_correct": False},
            {"text": "B", "is_correct": False},
        ],
    }, format="json")

    assert response.status_code == 400
    assert not Question.objects.filter(exam=exam, prompt="Choose").exists()


@pytest.mark.django_db
def test_course_owner_can_close_exam():
    teacher = User.objects.create_user(email="closer@test.com", password="p", role="teacher")
    student = User.objects.create_user(email="closing-student@test.com", password="p", role="student")
    exam, _ = make_exam(teacher, student)
    client = APIClient(); client.force_authenticate(teacher)

    response = client.post(f"/api/exams/{exam.id}/close/")

    assert response.status_code == 200
    exam.refresh_from_db()
    assert exam.status == Exam.Status.CLOSED


@pytest.mark.django_db
def test_draft_exam_cannot_be_closed():
    teacher = User.objects.create_user(email="draft-owner@test.com", password="p", role="teacher")
    course = Course.objects.create(title="C", teacher=teacher)
    now = timezone.now()
    exam = Exam.objects.create(
        course=course,
        title="Draft",
        duration_minutes=60,
        opens_at=now,
        closes_at=now + timedelta(hours=1),
    )
    client = APIClient(); client.force_authenticate(teacher)

    response = client.post(f"/api/exams/{exam.id}/close/")

    assert response.status_code == 400
    exam.refresh_from_db()
    assert exam.status == Exam.Status.DRAFT


@pytest.mark.django_db
def test_student_cannot_create_or_modify_exam():
    teacher = User.objects.create_user(email="owner@test.com", password="p", role="teacher")
    student = User.objects.create_user(email="enrolled@test.com", password="p", role="student")
    exam, _ = make_exam(teacher, student)
    client = APIClient(); client.force_authenticate(student)
    now = timezone.now()

    create = client.post("/api/exams/", {
        "course": exam.course_id,
        "title": "Unauthorized",
        "duration_minutes": 60,
        "opens_at": now.isoformat(),
        "closes_at": (now + timedelta(hours=1)).isoformat(),
    }, format="json")
    update = client.patch(f"/api/exams/{exam.id}/", {"title": "Changed"})
    delete = client.delete(f"/api/exams/{exam.id}/")

    assert create.status_code == 403
    assert update.status_code == 403
    assert delete.status_code == 403
    exam.refresh_from_db()
    assert exam.title == "E"


@pytest.mark.django_db
def test_course_owner_can_list_exam_attempts():
    teacher = User.objects.create_user(email="grader@test.com", password="p", role="teacher")
    student = User.objects.create_user(email="attempt@test.com", password="p", role="student")
    exam, _ = make_exam(teacher, student)
    attempt = ExamAttempt.objects.create(exam=exam, student=student)
    client = APIClient(); client.force_authenticate(teacher)

    response = client.get(f"/api/exams/{exam.id}/attempts/")

    assert response.status_code == 200
    assert response.data["results"][0]["id"] == attempt.id
    assert response.data["results"][0]["student_email"] == student.email


@pytest.mark.django_db
def test_other_teacher_cannot_list_exam_attempts():
    owner = User.objects.create_user(email="owner2@test.com", password="p", role="teacher")
    other_teacher = User.objects.create_user(email="other@test.com", password="p", role="teacher")
    student = User.objects.create_user(email="attempt2@test.com", password="p", role="student")
    exam, _ = make_exam(owner, student)
    client = APIClient(); client.force_authenticate(other_teacher)

    response = client.get(f"/api/exams/{exam.id}/attempts/")

    assert response.status_code == 403


@pytest.mark.django_db
def test_full_flow_answer_and_submit():
    teacher = User.objects.create_user(email="t@t.com", password="p", role="teacher")
    student = User.objects.create_user(email="s@t.com", password="p", role="student")
    exam, q = make_exam(teacher, student)
    client = APIClient(); client.force_authenticate(student)
    r = client.post(f"/api/exams/{exam.id}/start/")
    assert r.status_code == 201
    attempt_id = r.data["id"]

    r = client.post(f"/api/attempts/{attempt_id}/answers/", {
        "question_id": q.id, "text_answer": "",
        "selected_option_ids": [q.options.get(is_correct=True).id],
    }, format="json")
    assert r.status_code == 200

    r = client.post(f"/api/attempts/{attempt_id}/submit/")
    assert r.status_code == 200
    assert r.data["status"] == "submitted"

    # idempotent
    r = client.post(f"/api/attempts/{attempt_id}/submit/")
    assert r.status_code == 200
    assert r.data["status"] == "submitted"


@pytest.mark.django_db
def test_cannot_save_after_submit():
    teacher = User.objects.create_user(email="t@t.com", password="p", role="teacher")
    student = User.objects.create_user(email="s@t.com", password="p", role="student")
    exam, q = make_exam(teacher, student)
    client = APIClient(); client.force_authenticate(student)
    attempt_id = client.post(f"/api/exams/{exam.id}/start/").data["id"]
    client.post(f"/api/attempts/{attempt_id}/submit/")
    r = client.post(f"/api/attempts/{attempt_id}/answers/",
                    {"question_id": q.id, "selected_option_ids": []}, format="json")
    assert r.status_code == 400


@pytest.mark.django_db
def test_cannot_save_after_deadline_and_attempt_is_submitted():
    teacher = User.objects.create_user(email="deadline-t@test.com", password="p", role="teacher")
    student = User.objects.create_user(email="deadline-s@test.com", password="p", role="student")
    exam, question = make_exam(teacher, student)
    attempt = ExamAttempt.objects.create(exam=exam, student=student)
    attempt.started_at = timezone.now() - timedelta(minutes=61)
    attempt.save(update_fields=["started_at"])
    client = APIClient(); client.force_authenticate(student)

    response = client.post(f"/api/attempts/{attempt.id}/answers/", {
        "question_id": question.id,
        "selected_option_ids": [],
    }, format="json")

    assert response.status_code == 400
    attempt.refresh_from_db()
    assert attempt.status == ExamAttempt.Status.SUBMITTED
    assert EventLog.objects.filter(attempt=attempt, kind="auto_submitted").exists()
