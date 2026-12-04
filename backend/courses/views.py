from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from django.db.models import Q
from django.http import FileResponse
from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404

from .models import Course, Enrollment
from .materials import CourseMaterialError, extract_course_text, safe_filename
from .models import CourseMaterial
from .models import Promotion
from .serializers import (
    CourseMaterialSerializer, CourseMaterialUploadSerializer,
    CourseSerializer, EnrollmentSerializer, PromotionSerializer,
)

User = get_user_model()


def _can_manage_course(user, course):
    return user.role == "admin" or (
        user.role == "teacher" and course.teacher_id == user.id
    )


def _can_view_course(user, course):
    if _can_manage_course(user, course):
        return True
    return user.role == "student" and (
        course.promotions.filter(students=user).exists()
        or course.enrollments.filter(student=user).exists()
    )


class PromotionListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = PromotionSerializer
    queryset = Promotion.objects.filter(active=True, filiere__active=True).select_related("filiere")


class CourseListCreateView(generics.ListCreateAPIView):
    serializer_class = CourseSerializer

    def get_queryset(self):
        user = self.request.user
        if user.role == "admin":
            return Course.objects.all()
        if user.role == "teacher":
            return Course.objects.filter(teacher=user)
        return Course.objects.filter(
            Q(promotions__students=user) | Q(enrollments__student=user)
        ).distinct()

    def perform_create(self, serializer):
        user = self.request.user
        if user.role not in ("teacher", "admin"):
            raise PermissionDenied("Seul un enseignant ou admin peut créer un cours.")
        teacher = user if user.role == "teacher" else serializer.validated_data.get("teacher", user)
        serializer.save(teacher=teacher)


class CourseDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CourseSerializer

    def get_queryset(self):
        user = self.request.user
        if user.role == "admin":
            return Course.objects.all()
        if user.role == "teacher":
            return Course.objects.filter(teacher=user)
        return Course.objects.filter(
            Q(promotions__students=user) | Q(enrollments__student=user)
        ).distinct()

    def perform_update(self, serializer):
        if not _can_manage_course(self.request.user, serializer.instance):
            raise PermissionDenied("Seul l'enseignant du cours ou un admin peut le modifier.")
        if self.request.user.role == "admin":
            serializer.save()
        else:
            teacher = serializer.validated_data.get("teacher")
            if teacher and teacher.id != self.request.user.id:
                raise PermissionDenied("Seul un admin peut réassigner un cours.")
            serializer.save(teacher=self.request.user)

    def perform_destroy(self, instance):
        if not _can_manage_course(self.request.user, instance):
            raise PermissionDenied("Seul l'enseignant du cours ou un admin peut le supprimer.")
        instance.delete()


class EnrollView(APIView):
    def post(self, request, pk):
        course = get_object_or_404(Course, pk=pk)
        if not _can_manage_course(request.user, course):
            raise PermissionDenied("Seul l'enseignant du cours ou un admin peut inscrire.")

        email = request.data.get("student_email")
        if not email:
            raise ValidationError({"student_email": "Requis."})
        student = User.objects.filter(email=email, role="student").first()
        if not student:
            raise ValidationError({"student_email": "Étudiant introuvable."})
        enrollment, created = Enrollment.objects.get_or_create(course=course, student=student)
        return Response(EnrollmentSerializer(enrollment).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class EnrollmentListView(generics.ListAPIView):
    serializer_class = EnrollmentSerializer

    def get_queryset(self):
        course = get_object_or_404(Course, pk=self.kwargs["pk"])
        if not _can_manage_course(self.request.user, course):
            raise PermissionDenied()
        return course.enrollments.select_related("student").all()


class EnrollmentDetailView(APIView):
    def delete(self, request, pk, enrollment_pk):
        course = get_object_or_404(Course, pk=pk)
        if not _can_manage_course(request.user, course):
            raise PermissionDenied()
        enrollment = get_object_or_404(course.enrollments, pk=enrollment_pk)
        enrollment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CourseMaterialListCreateView(APIView):
    def get(self, request, pk):
        course = get_object_or_404(Course, pk=pk)
        if not _can_view_course(request.user, course):
            raise PermissionDenied()
        materials = course.materials.all()
        return Response(CourseMaterialSerializer(materials, many=True).data)

    def post(self, request, pk):
        course = get_object_or_404(Course, pk=pk)
        if not _can_manage_course(request.user, course):
            raise PermissionDenied()
        serializer = CourseMaterialUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        upload = serializer.validated_data["file"]
        try:
            extracted_text = extract_course_text(upload)
        except CourseMaterialError as exc:
            raise ValidationError({"file": str(exc)}) from exc

        filename = safe_filename(upload.name)
        upload.seek(0)
        material = CourseMaterial.objects.create(
            course=course,
            filename=filename,
            file_type=filename.rsplit(".", 1)[-1].lower(),
            file_size=upload.size,
            extracted_text=extracted_text,
            uploaded_by=request.user,
            original_file=upload,
        )
        return Response(CourseMaterialSerializer(material).data, status=status.HTTP_201_CREATED)


class CourseMaterialDetailView(APIView):
    def get(self, request, pk, material_pk):
        course = get_object_or_404(Course, pk=pk)
        if not _can_view_course(request.user, course):
            raise PermissionDenied()
        material = get_object_or_404(course.materials, pk=material_pk)
        if not material.original_file:
            raise ValidationError("Le fichier original n’est plus disponible au téléchargement.")
        response = FileResponse(material.original_file.open("rb"), as_attachment=True, filename=material.filename)
        response["X-Content-Type-Options"] = "nosniff"
        return response

    def delete(self, request, pk, material_pk):
        course = get_object_or_404(Course, pk=pk)
        if not _can_manage_course(request.user, course):
            raise PermissionDenied()
        material = get_object_or_404(course.materials, pk=material_pk)
        material.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
