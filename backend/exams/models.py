import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone
from courses.models import Course


class Exam(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Brouillon"
        PUBLISHED = "published", "Publié"
        CLOSED = "closed", "Clos"

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="exams")
    title = models.CharField(max_length=200)
    instructions = models.TextField(blank=True)
    duration_minutes = models.PositiveIntegerField()
    opens_at = models.DateTimeField()
    closes_at = models.DateTimeField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "examen"
        verbose_name_plural = "Examens"

    def __str__(self):
        return self.title

    def total_points(self):
        return sum(q.points for q in self.questions.all())


class Question(models.Model):
    class Type(models.TextChoices):
        MCQ_SINGLE = "mcq_single", "QCM (une réponse)"
        MCQ_MULTIPLE = "mcq_multiple", "QCM (plusieurs réponses)"
        TEXT = "text", "Réponse rédigée"

    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="questions")
    prompt = models.TextField()
    type = models.CharField(max_length=20, choices=Type.choices)
    points = models.PositiveIntegerField(default=1)
    order = models.PositiveIntegerField(default=0)
    rubric = models.TextField(blank=True, help_text="Critères de correction pour les réponses rédigées")

    class Meta:
        ordering = ["order", "id"]
        verbose_name = "question"
        verbose_name_plural = "Questions"


class QuestionOption(models.Model):
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name="options")
    text = models.CharField(max_length=500)
    is_correct = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]
        verbose_name = "option de réponse"
        verbose_name_plural = "Options de réponse"


class ExamAttempt(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress", "En cours"
        SUBMITTED = "submitted", "Soumis"
        CORRECTED = "corrected", "Corrigé"

    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="attempts")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                 related_name="attempts")
    started_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices,
                              default=Status.IN_PROGRESS)
    submission_key = models.UUIDField(default=uuid.uuid4, editable=False)

    class Meta:
        unique_together = [("exam", "student")]
        verbose_name = "tentative d’examen"
        verbose_name_plural = "Tentatives d’examen"

    def deadline(self):
        return self.started_at + timezone.timedelta(minutes=self.exam.duration_minutes)

    def is_time_up(self, now=None):
        return (now or timezone.now()) >= self.deadline()


class ExamRegistration(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "En attente"
        APPROVED = "approved", "Approuvée"
        REJECTED = "rejected", "Refusée"

    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="registrations")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="exam_registrations")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    requested_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_exam_registrations")

    class Meta:
        ordering = ["status", "requested_at"]
        constraints = [models.UniqueConstraint(fields=["exam", "student"], name="unique_exam_student_registration")]
        verbose_name = "demande d’inscription à un examen"
        verbose_name_plural = "Demandes d’inscription aux examens"


class Answer(models.Model):
    attempt = models.ForeignKey(ExamAttempt, on_delete=models.CASCADE, related_name="answers")
    question = models.ForeignKey(Question, on_delete=models.CASCADE)
    text_answer = models.TextField(blank=True)
    selected_option_ids = models.JSONField(default=list, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("attempt", "question")]
        verbose_name = "réponse"
        verbose_name_plural = "Réponses"


class EventLog(models.Model):
    attempt = models.ForeignKey(ExamAttempt, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=50)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        verbose_name = "événement de suivi"
        verbose_name_plural = "Journal d’événements"
