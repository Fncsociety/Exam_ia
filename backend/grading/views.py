from django.core.exceptions import ImproperlyConfigured
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from exams.models import ExamAttempt, Answer
from exams.services import ensure_all_answers
from ai.base import AIProviderError
from courses.models import Course
from .models import AIGradingSuggestion, FinalGrade
from .serializers import (
    AIGradingSuggestionSerializer, FinalGradeSerializer,
    GradeAnswerPayloadSerializer, AttemptCorrectionViewSerializer,
)
from .services import grade_attempt, finalize_answer, attempt_summary


class AIServiceUnavailable(APIException):
    status_code = 503
    default_code = "ai_service_unavailable"


def _owns_attempt(user, attempt):
    return user.role == "admin" or \
        (user.role == "teacher" and attempt.exam.course.teacher_id == user.id)


class GradeAttemptView(APIView):
    def post(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if not _owns_attempt(request.user, attempt):
            raise PermissionDenied()
        try:
            grade_attempt(attempt, request.user)
        except ValueError as e:
            raise ValidationError(str(e))
        except AIProviderError as e:
            raise AIServiceUnavailable(str(e)) from e
        except ImproperlyConfigured as e:
            raise AIServiceUnavailable(str(e)) from e
        return Response(attempt_summary(attempt))


class AttemptCorrectionView(APIView):
    """Retourne pour l'enseignant l'état complet de la correction."""
    def get(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if not _owns_attempt(request.user, attempt):
            raise PermissionDenied()
        ensure_all_answers(attempt)
        rows = []
        for a in attempt.answers.select_related("question"):
            latest = a.ai_suggestions.first()
            fg = getattr(a, "final_grade", None)
            rows.append({
                "answer_id": a.id,
                "question_id": a.question_id,
                "question_prompt": a.question.prompt,
                "question_type": a.question.type,
                "max_points": a.question.points,
                "text_answer": a.text_answer,
                "selected_option_ids": a.selected_option_ids or [],
                "ai_score": latest.proposed_score if latest else None,
                "ai_justification": latest.justification if latest else None,
                "ai_confidence": latest.confidence if latest else None,
                "ai_uncertainties": latest.uncertainties if latest else None,
                "ai_sources": latest.source_materials if latest else [],
                "final_score": fg.score if fg else None,
                "validated": fg is not None,
            })
        return Response({
            "attempt": attempt.id,
            "summary": attempt_summary(attempt),
            "rows": AttemptCorrectionViewSerializer(rows, many=True).data,
        })


class FinalizeAnswerView(APIView):
    def post(self, request, pk):
        answer = get_object_or_404(Answer, pk=pk)
        attempt = answer.attempt
        if not _owns_attempt(request.user, attempt):
            raise PermissionDenied()
        ser = GradeAnswerPayloadSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            fg = finalize_answer(answer, request.user, ser.validated_data["score"],
                                 ser.validated_data.get("comment", ""))
        except ValueError as e:
            raise ValidationError(str(e))
        return Response(FinalGradeSerializer(fg).data)


class AttemptSummaryView(APIView):
    def get(self, request, pk):
        attempt = get_object_or_404(ExamAttempt, pk=pk)
        if attempt.student_id != request.user.id and not _owns_attempt(request.user, attempt):
            raise PermissionDenied()
        return Response(attempt_summary(attempt))


class MyResultsView(APIView):
    def get(self, request):
        attempts = ExamAttempt.objects.filter(student=request.user) \
            .exclude(status=ExamAttempt.Status.IN_PROGRESS)
        return Response([attempt_summary(a) for a in attempts])
