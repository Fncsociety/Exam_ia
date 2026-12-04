from decimal import Decimal
from django.db import transaction

from ai.base import AIProviderError
from ai.factory import get_provider
from courses.materials import retrieve_course_context
from exams.services import ensure_all_answers
from exams.models import Answer, ExamAttempt, Question
from .models import AIGradingSuggestion, FinalGrade


def _auto_score_mcq(question: Question, answer: Answer) -> tuple[Decimal, str]:
    correct = set(question.options.filter(is_correct=True).values_list("id", flat=True))
    selected = set(answer.selected_option_ids or [])
    if question.type == Question.Type.MCQ_SINGLE:
        ok = len(correct) == 1 and selected == correct
        return (Decimal(question.points) if ok else Decimal(0),
                "Réponse unique correcte." if ok else "Réponse incorrecte.")
    # MCQ_MULTIPLE : points au prorata, tout ou rien ? On fait simple : tout ou rien.
    ok = selected == correct
    return (Decimal(question.points) if ok else Decimal(0),
            "Toutes les bonnes réponses cochées." if ok else "Sélection incorrecte.")


def grade_attempt(attempt: ExamAttempt, teacher) -> list[AIGradingSuggestion]:
    if attempt.status == ExamAttempt.Status.IN_PROGRESS:
        raise ValueError("Tentative non soumise.")
    ensure_all_answers(attempt)
    suggestions = []
    provider = None
    for answer in attempt.answers.select_related("question").all():
        question = answer.question
        if hasattr(answer, "final_grade"):
            continue
        if question.type in (Question.Type.MCQ_SINGLE, Question.Type.MCQ_MULTIPLE):
            score, just = _auto_score_mcq(question, answer)
            s = AIGradingSuggestion.objects.create(
                answer=answer, proposed_score=score, justification=just,
                confidence=Decimal("1.00"), uncertainties="",
                provider="auto-mcq", model_name="", source_materials=[],
            )
        else:
            if provider is None:
                provider = get_provider()
            course_context, sources = retrieve_course_context(
                attempt.exam.course,
                "\n".join((question.prompt, question.rubric, answer.text_answer)),
            )
            result = provider.evaluate(
                prompt=question.prompt,
                rubric=question.rubric,
                max_points=question.points,
                student_answer=answer.text_answer,
                course_context=course_context,
            )
            score = Decimal(str(result.score))
            conf = Decimal(str(result.confidence))
            if not 0 <= score <= question.points or not 0 <= conf <= 1:
                raise AIProviderError("Le fournisseur IA a renvoyé un résultat hors limites.")
            uncertainties = result.uncertainties
            if not sources:
                no_course_source = (
                    "Aucun extrait pertinent des supports du cours n’a été retrouvé; "
                    "la proposition peut s’appuyer sur des connaissances générales."
                )
                uncertainties = "; ".join(filter(None, (uncertainties, no_course_source)))
            s = AIGradingSuggestion.objects.create(
                answer=answer, proposed_score=score, justification=result.justification,
                confidence=conf, uncertainties=uncertainties,
                provider=result.provider, model_name=result.model, source_materials=sources,
            )
        suggestions.append(s)
    return suggestions


@transaction.atomic
def finalize_answer(answer: Answer, teacher, score: Decimal, comment: str = "") -> FinalGrade:
    if not (0 <= score <= answer.question.points):
        raise ValueError("Score hors barème.")
    fg, _ = FinalGrade.objects.update_or_create(
        answer=answer,
        defaults={"score": score, "validated_by": teacher, "comment": comment},
    )
    # Vérifie si toutes les réponses sont validées
    attempt = answer.attempt
    all_answers = attempt.answers.all()
    if all_answers.exists() and all_answers.count() == attempt.exam.questions.count() and all(hasattr(a, "final_grade") for a in all_answers):
        attempt.status = ExamAttempt.Status.CORRECTED
        attempt.save(update_fields=["status"])
    return fg


def attempt_summary(attempt: ExamAttempt):
    total = sum(attempt.exam.questions.values_list("points", flat=True))
    final_total = Decimal("0")
    graded = 0
    for a in attempt.answers.select_related("question"):
        if hasattr(a, "final_grade"):
            final_total += a.final_grade.score
            graded += 1
    pending = max(attempt.exam.questions.count() - graded, 0)
    return {
        "attempt_id": attempt.id,
        "total_points": total,
        "final_score": str(final_total),
        "pending": pending,
        "corrected": pending == 0,
    }
