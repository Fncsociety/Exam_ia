from rest_framework import serializers
from .models import AIGradingSuggestion, FinalGrade
from exams.models import Answer


class AIGradingSuggestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AIGradingSuggestion
        fields = ["id", "answer", "proposed_score", "justification",
                  "confidence", "uncertainties", "provider", "model_name",
                  "source_materials", "created_at"]
        read_only_fields = fields


class FinalGradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinalGrade
        fields = ["id", "answer", "score", "validated_by", "comment", "validated_at"]
        read_only_fields = ["id", "answer", "validated_by", "validated_at"]


class GradeAnswerPayloadSerializer(serializers.Serializer):
    score = serializers.DecimalField(max_digits=6, decimal_places=2)
    comment = serializers.CharField(allow_blank=True, required=False)


class AttemptCorrectionViewSerializer(serializers.Serializer):
    """Vue lecture seule de l'état de correction d'une tentative."""
    answer_id = serializers.IntegerField()
    question_id = serializers.IntegerField()
    question_prompt = serializers.CharField()
    question_type = serializers.CharField()
    max_points = serializers.IntegerField()
    text_answer = serializers.CharField(allow_blank=True)
    selected_option_ids = serializers.ListField(child=serializers.IntegerField())
    ai_score = serializers.DecimalField(max_digits=6, decimal_places=2, allow_null=True)
    ai_justification = serializers.CharField(allow_blank=True, allow_null=True)
    ai_confidence = serializers.DecimalField(max_digits=3, decimal_places=2, allow_null=True)
    ai_uncertainties = serializers.CharField(allow_blank=True, allow_null=True)
    ai_sources = serializers.ListField(child=serializers.CharField())
    final_score = serializers.DecimalField(max_digits=6, decimal_places=2, allow_null=True)
    validated = serializers.BooleanField()
