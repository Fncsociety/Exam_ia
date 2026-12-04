from django.conf import settings
from django.db import models
from exams.models import Answer, ExamAttempt


class AIGradingSuggestion(models.Model):
    answer = models.ForeignKey(Answer, on_delete=models.CASCADE, related_name="ai_suggestions")
    proposed_score = models.DecimalField(max_digits=6, decimal_places=2)
    justification = models.TextField()
    confidence = models.DecimalField(max_digits=3, decimal_places=2, default=0)
    uncertainties = models.TextField(blank=True)
    provider = models.CharField(max_length=50)
    model_name = models.CharField(max_length=100, blank=True)
    source_materials = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "suggestion de correction IA"
        verbose_name_plural = "Suggestions de correction IA"


class FinalGrade(models.Model):
    answer = models.OneToOneField(Answer, on_delete=models.CASCADE, related_name="final_grade")
    score = models.DecimalField(max_digits=6, decimal_places=2)
    validated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    comment = models.TextField(blank=True)
    validated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "note validée"
        verbose_name_plural = "Notes validées"
