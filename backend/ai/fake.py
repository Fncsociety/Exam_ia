from .base import AIProvider, AIEvaluation


class FakeProvider(AIProvider):
    """Utilisé en tests et en dev sans clé API. Résultat déterministe et signalé comme incertain."""
    def evaluate(self, prompt, rubric, max_points, student_answer, course_context=""):
        has_answer = bool(student_answer and student_answer.strip())
        score = float(max_points) * 0.5 if has_answer else 0.0
        return AIEvaluation(
            score=score,
            justification="Évaluation simulée : aucune IA réelle n'a été appelée.",
            confidence=0.3,
            uncertainties="Fournisseur fake : ne pas utiliser en production.",
            provider="fake",
            model="fake-v1",
        )
