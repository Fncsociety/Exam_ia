from django.urls import path
from .views import (
    GradeAttemptView, AttemptCorrectionView, FinalizeAnswerView,
    AttemptSummaryView, MyResultsView,
)

urlpatterns = [
    path("attempts/<int:pk>/grade/", GradeAttemptView.as_view()),
    path("attempts/<int:pk>/correction/", AttemptCorrectionView.as_view()),
    path("attempts/<int:pk>/summary/", AttemptSummaryView.as_view()),
    path("answers/<int:pk>/finalize/", FinalizeAnswerView.as_view()),
    path("results/mine/", MyResultsView.as_view()),
]
