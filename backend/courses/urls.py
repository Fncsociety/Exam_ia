from django.urls import path
from .views import (
    CourseListCreateView, CourseDetailView, EnrollView,
    EnrollmentListView, EnrollmentDetailView,
    CourseMaterialListCreateView, CourseMaterialDetailView,
    PromotionListView,
)

urlpatterns = [
    path("promotions/", PromotionListView.as_view()),
    path("courses/", CourseListCreateView.as_view()),
    path("courses/<int:pk>/", CourseDetailView.as_view()),
    path("courses/<int:pk>/enroll/", EnrollView.as_view()),
    path("courses/<int:pk>/enrollments/", EnrollmentListView.as_view()),
    path("courses/<int:pk>/enrollments/<int:enrollment_pk>/", EnrollmentDetailView.as_view()),
    path("courses/<int:pk>/materials/", CourseMaterialListCreateView.as_view()),
    path("courses/<int:pk>/materials/<int:material_pk>/", CourseMaterialDetailView.as_view()),
    path("courses/<int:pk>/materials/<int:material_pk>/download/", CourseMaterialDetailView.as_view()),
]
