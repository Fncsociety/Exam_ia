from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class AIEvaluation:
    score: float
    justification: str
    confidence: float
    uncertainties: str
    provider: str
    model: str


class AIProviderError(RuntimeError):
    pass


class AIProvider(ABC):
    @abstractmethod
    def evaluate(self, prompt: str, rubric: str, max_points: int,
                 student_answer: str, course_context: str = "") -> AIEvaluation:
        ...
