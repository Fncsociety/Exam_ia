from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, permissions, serializers
from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Q

from courses.models import Course, Enrollment
from .models import Exam, Question, ExamAttempt, Answer, ExamRegistration
from .serializers import (
    ExamSerializer, QuestionTeacherSerializer, QuestionStudentSerializer,
    ExamAttemptSerializer, AnswerSerializer, EventLogSerializer, ExamRegistrationSerializer,
)
from .services import save_answer, auto_submit_if_time_up, log_event, ensure_all_answers
from ai.base import AIProviderError
from ai.factory import get_provider


def _teacher_owns_course(user, course):
    return user.role == "admin" or (user.role == "teacher" and course.teacher_id == user.id)


class ExamListCreateView(generics.ListCreateAPIView):
    serializer_class = ExamSerializer

    def get_queryset(self):
        user = self.request.user
        course_id = self.request.query_params.get("course")
        qs = Exam.objects.all()
        if course_id:
            qs = qs.filter(course_id=course_id)
        if user.role == "admin":
            return qs
        if user.role == "teacher":
            return qs.filter(course__teacher=user)
        return qs.filter(
            status=Exam.Status.PUBLISHED
        ).filter(
            Q(course__promotions__students=user) | Q(course__enrollments__student=user)
        ).distinct()

    def perform_create(self, serializer):
        course = serializer.validated_data["course"]
        if not _teacher_owns_course(self.request.user, course):
            raise PermissionDenied("Vous ne gérez pas ce cours.")
        serializer.save()


class ExamDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ExamSerializer
    queryset = Exam.objects.all()

    def get_queryset(self):
        user = self.request.user
        if user.role == "admin":
            return Exam.objects.all()
        if user.role == "teacher":
            return Exam.objects.filter(course__teacher=user)
        return Exam.objects.filter(status=Exam.Status.PUBLISHED).filter(
            Q(course__promotions__students=user) | Q(course__enrollments__student=user)
        ).distinct()

    def perform_update(self, serializer):
        course = serializer.validated_data.get("course", serializer.instance.course)
        if not _teacher_owns_course(self.request.user, course):
            raise PermissionDenied("Vous ne gérez pas ce cours.")
        serializer.save()

    def perform_destroy(self, instance):
        if not _teacher_owns_course(self.request.user, instance.course):
            raise PermissionDenied("Vous ne gérez pas ce cours.")
        instance.delete()


class ExamAttemptListView(generics.ListAPIView):
    serializer_class = ExamAttemptSerializer

    def get_queryset(self):
        exam = get_object_or_404(Exam, pk=self.kwargs["exam_pk"])
        if not _teacher_owns_course(self.request.user, exam.course):
            raise PermissionDenied()
        return exam.attempts.select_related("student").order_by("-started_at", "-id")


class ExamRegistrationListView(generics.ListAPIView):
    serializer_class = ExamRegistrationSerializer

    def get_queryset(self):
        exam = get_object_or_404(Exam, pk=self.kwargs["exam_pk"])
        if not _teacher_owns_course(self.request.user, exam.course):
            raise PermissionDenied()
        return exam.registrations.select_related("student", "student__promotion", "student__promotion__filiere").all()


class RequestExamRegistrationView(APIView):
    def post(self, request, exam_pk):
        if request.user.role != "student":
            raise PermissionDenied("Seuls les étudiants peuvent demander une place à un examen.")
        exam = get_object_or_404(Exam, pk=exam_pk, status=Exam.Status.PUBLISHED)
        belongs_to_promotion = bool(request.user.promotion_id and exam.course.promotions.filter(pk=request.user.promotion_id).exists())
        legacy_course_enrollment = Enrollment.objects.filter(course=exam.course, student=request.user).exists()
        if not (belongs_to_promotion or legacy_course_enrollment):
            raise PermissionDenied("Cet examen n’est pas destiné à votre promotion.")
        registration, created = ExamRegistration.objects.get_or_create(exam=exam, student=request.user)
        if not created and registration.status == ExamRegistration.Status.REJECTED:
            registration.status = ExamRegistration.Status.PENDING
            registration.reviewed_at = None
            registration.reviewed_by = None
            registration.requested_at = timezone.now()
            registration.save(update_fields=["status", "reviewed_at", "reviewed_by", "requested_at"])
        return Response(ExamRegistrationSerializer(registration).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class DecideExamRegistrationView(APIView):
    def post(self, request, pk):
        registration = get_object_or_404(ExamRegistration.objects.select_related("exam__course"), pk=pk)
        if not _teacher_owns_course(request.user, registration.exam.course):
            raise PermissionDenied()
        decision = request.data.get("decision")
        if decision not in (ExamRegistration.Status.APPROVED, ExamRegistration.Status.REJECTED):
            raise ValidationError({"decision": "Choisissez approved ou rejected."})
        if registration.status != ExamRegistration.Status.PENDING:
            raise ValidationError("Cette demande a déjà été examinée.")
        registration.status = decision
        registration.reviewed_at = timezone.now()
        registration.reviewed_by = request.user
        registration.save(update_fields=["status", "reviewed_at", "reviewed_by"])
        return Response(ExamRegistrationSerializer(registration).data)


class PublishExamView(APIView):
    def post(self, request, pk):
        exam = get_object_or_404(Exam, pk=pk)
        if not _teacher_owns_course(request.user, exam.course):
            raise PermissionDenied()
        if exam.status != Exam.Status.DRAFT:
            raise ValidationError("Seul un examen brouillon peut être publié.")
        if not exam.questions.exists():
            raise ValidationError("Ajoutez au moins une question avant de publier l’examen.")
        exam.status = Exam.Status.PUBLISHED
        exam.save(update_fields=["status"])
        return Response(ExamSerializer(exam).data)


class GenerateExamQuestionsView(APIView):
    def post(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("course"), pk=pk)
        if not _teacher_owns_course(request.user, exam.course):
            raise PermissionDenied()
        if exam.status != Exam.Status.DRAFT:
            raise ValidationError("La génération est disponible uniquement pour un examen brouillon.")
        class GenerationRequestSerializer(serializers.Serializer):
            count = serializers.IntegerField(min_value=1, max_value=20, required=False, default=5)
            type = serializers.ChoiceField(choices=Question.Type.choices, required=False, default=Question.Type.MCQ_SINGLE)
            points = serializers.IntegerField(min_value=1, max_value=100, required=False, default=1)
            instructions = serializers.CharField(required=False, allow_blank=True, max_length=2000)

        serializer = GenerationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            generated = get_provider().generate_questions(
                exam=exam, count=serializer.validated_data.get("count", 5),
                question_type=serializer.validated_data.get("type", Question.Type.MCQ_SINGLE),
                points=serializer.validated_data.get("points", 1),
                instructions=serializer.validated_data.get("instructions", ""),
            )
        except AIProviderError as exc:
            raise ValidationError({"ai": str(exc)}) from exc
        created = []
        with transaction.atomic():
            start_order = exam.questions.count()
            for item in generated:
                item["order"] += start_order
                question_serializer = QuestionTeacherSerializer(data=item, context={"request": request})
                question_serializer.is_valid(raise_exception=True)
                created.append(question_serializer.save(exam=exam))
        return Response(QuestionTeacherSerializer(created, many=True).data, status=status.HTTP_201_CREATED)


class CloseExamView(APIView):
    def post(self, request, pk):
        exam = get_object_or_404(Exam, pk=pk)
        if not _teacher_owns_course(request.user, exam.course):
            raise PermissionDenied()
        if exam.status != Exam.Status.PUBLISHED:
            raise ValidationError("Seul un examen publié peut être clos.")
        exam.status = Exam.Status.CLOSED
        exam.save(update_fields=["status"])
        return Response(ExamSerializer(exam).data)


class QuestionListCreateView(generics.ListCreateAPIView):
    def get_serializer_class(self):
        user = self.request.user
        if user.role in ("teacher", "admin"):
            return QuestionTeacherSerializer
        return QuestionStudentSerializer

    def get_queryset(self):
        exam = get_object_or_404(Exam, pk=self.kwargs["exam_pk"])
        user = self.request.user
        if user.role == "admin" or (user.role == "teacher" and exam.course.teacher_id == user.id):
            return exam.questions.all()
        # étudiant : seulement si publié et inscrit
        eligible = bool(user.promotion_id and exam.course.promotions.filter(pk=user.promotion_id).exists()) or Enrollment.objects.filter(course=exam.course, student=user).exists()
        registration = ExamRegistration.objects.filter(exam=exam, student=user).first()
        if not eligible or not registration or registration.status != ExamRegistration.Status.APPROVED:
            raise PermissionDenied("Votre demande doit être approuvée pour voir les questions.")
        if exam.status != Exam.Status.PUBLISHED:
            raise PermissionDenied()
        return exam.questions.all()

    def perform_create(self, serializer):
        exam = get_object_or_404(Exam, pk=self.kwargs["exam_pk"])
        if not _teacher_owns_course(self.request.user, exam.course):
            raise PermissionDenied()
        serializer.save(exam=exam)


class QuestionDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = QuestionTeacherSerializer
    queryset = Question.objects.all()

    def get_queryset(self):
        user = self.request.user
        if user.role == "admin":
            return Question.objects.all()
        return Question.objects.filter(exam__course__teacher=user)


class StartAttemptView(APIView):
    def post(self, request, exam_pk):
        exam = get_object_or_404(Exam, pk=exam_pk)
        if exam.status != Exam.Status.PUBLISHED:
            raise ValidationError("Examen non publié.")
        now = timezone.now()
        if not (exam.opens_at <= now <= exam.closes_at):
            raise ValidationError("Examen hors période.")
        if request.user.role != "student":
            raise PermissionDenied("Seuls les étudiants peuvent passer cet examen.")
        eligible = bool(request.user.promotion_id and exam.course.promotions.filter(pk=request.user.promotion_id).exists()) or Enrollment.objects.filter(course=exam.course, student=request.user).exists()
        registration = ExamRegistration.objects.filter(exam=exam, student=request.user).first()
        if not eligible or not registration or registration.status != ExamRegistration.Status.APPROVED:
            raise PermissionDenied("Votre demande doit être approuvée par l’enseignant avant de commencer.")
        attempt, created = ExamAttempt.objects.get_or_create(exam=exam, student=request.user)
        if created:
            log_event(attempt, "started")
        elif attempt.status == ExamAttempt.Status.IN_PROGRESS and attempt.is_time_up():
            auto_submit_if_time_up(attempt)
        return Response(ExamAttemptSerializer(attempt).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AttemptDetailView(APIView):
    def get(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if attempt.student_id != request.user.id and \
           not _teacher_owns_course(request.user, attempt.exam.course):
            raise PermissionDenied()
        auto_submit_if_time_up(attempt)
        data = ExamAttemptSerializer(attempt).data
        data["answers"] = AnswerSerializer(attempt.answers.all(), many=True).data
        data["events"] = EventLogSerializer(attempt.events.all(), many=True).data
        return Response(data)


class SaveAnswerView(APIView):
    def post(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if attempt.student_id != request.user.id:
            raise PermissionDenied()
        question_id = request.data.get("question_id")
        question = get_object_or_404(Question, pk=question_id, exam=attempt.exam)
        try:
            answer = save_answer(
                attempt, question,
                request.data.get("text_answer"),
                request.data.get("selected_option_ids"),
            )
        except ValueError as e:
            raise ValidationError(str(e))
        if answer is None:
            raise ValidationError("Temps écoulé.")
        return Response(AnswerSerializer(answer).data)


class SubmitAttemptView(APIView):
    def post(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if attempt.student_id != request.user.id:
            raise PermissionDenied()
        # idempotent
        if attempt.status == ExamAttempt.Status.IN_PROGRESS:
            attempt.status = ExamAttempt.Status.SUBMITTED
            attempt.submitted_at = timezone.now()
            attempt.save(update_fields=["status", "submitted_at"])
            ensure_all_answers(attempt)
            log_event(attempt, "submitted")
        return Response(ExamAttemptSerializer(attempt).data)


class LogEventView(APIView):
    def post(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if attempt.student_id != request.user.id:
            raise PermissionDenied()
        kind = request.data.get("kind")
        if not kind:
            raise ValidationError({"kind": "requis"})
        log_event(attempt, kind, **(request.data.get("metadata") or {}))
        return Response({"ok": True})
