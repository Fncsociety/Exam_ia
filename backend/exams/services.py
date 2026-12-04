from django.db import transaction
from django.utils import timezone
from .models import ExamAttempt, Answer, EventLog


def log_event(attempt: ExamAttempt, kind: str, **metadata):
    EventLog.objects.create(attempt=attempt, kind=kind, metadata=metadata)


def ensure_all_answers(attempt: ExamAttempt):
    existing = set(attempt.answers.values_list("question_id", flat=True))
    Answer.objects.bulk_create([
        Answer(attempt=attempt, question=question)
        for question in attempt.exam.questions.exclude(id__in=existing)
    ])


def auto_submit_if_time_up(attempt: ExamAttempt) -> bool:
    if attempt.status == ExamAttempt.Status.IN_PROGRESS and attempt.is_time_up():
        attempt.status = ExamAttempt.Status.SUBMITTED
        attempt.submitted_at = timezone.now()
        attempt.save(update_fields=["status", "submitted_at"])
        ensure_all_answers(attempt)
        log_event(attempt, "auto_submitted")
        return True
    return False


@transaction.atomic
def save_answer(attempt: ExamAttempt, question, text_answer: str | None,
                selected_option_ids: list | None) -> Answer | None:
    attempt = ExamAttempt.objects.select_for_update().get(pk=attempt.pk)
    if attempt.status != ExamAttempt.Status.IN_PROGRESS:
        raise ValueError("Tentative déjà soumise.")
    if attempt.is_time_up():
        auto_submit_if_time_up(attempt)
        return None

    answer, _ = Answer.objects.update_or_create(
        attempt=attempt, question=question,
        defaults={
            "text_answer": text_answer or "",
            "selected_option_ids": selected_option_ids or [],
        },
    )
    log_event(attempt, "answer_saved", question_id=question.id)
    return answer
