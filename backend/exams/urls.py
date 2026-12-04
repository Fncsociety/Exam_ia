from django.urls import path
from .views import (
    ExamListCreateView, ExamDetailView, ExamAttemptListView,
    ExamRegistrationListView, RequestExamRegistrationView, DecideExamRegistrationView,
    PublishExamView, CloseExamView, GenerateExamQuestionsView,
    QuestionListCreateView, QuestionDetailView,
    StartAttemptView, AttemptDetailView, SaveAnswerView, SubmitAttemptView, LogEventView,
)

urlpatterns = [
    path("exams/", ExamListCreateView.as_view()),
    path("exams/<int:pk>/", ExamDetailView.as_view()),
    path("exams/<int:exam_pk>/attempts/", ExamAttemptListView.as_view()),
    path("exams/<int:exam_pk>/registrations/", ExamRegistrationListView.as_view()),
    path("exams/<int:exam_pk>/request/", RequestExamRegistrationView.as_view()),
    path("exam-registrations/<int:pk>/decision/", DecideExamRegistrationView.as_view()),
    path("exams/<int:pk>/publish/", PublishExamView.as_view()),
    path("exams/<int:pk>/generate-questions/", GenerateExamQuestionsView.as_view()),
    path("exams/<int:pk>/close/", CloseExamView.as_view()),
    path("exams/<int:exam_pk>/questions/", QuestionListCreateView.as_view()),
    path("questions/<int:pk>/", QuestionDetailView.as_view()),
    path("exams/<int:exam_pk>/start/", StartAttemptView.as_view()),
    path("attempts/<int:pk>/", AttemptDetailView.as_view()),
    path("attempts/<int:pk>/answers/", SaveAnswerView.as_view()),
    path("attempts/<int:pk>/submit/", SubmitAttemptView.as_view()),
    path("attempts/<int:pk>/events/", LogEventView.as_view()),
]
