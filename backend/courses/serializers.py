from rest_framework import serializers
from django.contrib.auth import get_user_model
from pathlib import PurePosixPath
from django.db.models import Q
from .materials import MAX_FILE_SIZE, SUPPORTED_EXTENSIONS, safe_filename
from .models import Course, CourseMaterial, Enrollment, Promotion

User = get_user_model()


class EnrollmentSerializer(serializers.ModelSerializer):
    student_email = serializers.EmailField(source="student.email", read_only=True)

    class Meta:
        model = Enrollment
        fields = ["id", "course", "student", "student_email", "created_at"]
        read_only_fields = ["id", "created_at", "student_email"]


class CourseSerializer(serializers.ModelSerializer):
    teacher = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.TEACHER),
        required=False,
    )
    teacher_email = serializers.EmailField(source="teacher.email", read_only=True)
    enrollment_count = serializers.SerializerMethodField()
    promotions = serializers.PrimaryKeyRelatedField(queryset=Promotion.objects.filter(active=True), many=True, required=False)
    promotion_labels = serializers.StringRelatedField(source="promotions", many=True, read_only=True)

    class Meta:
        model = Course
        fields = ["id", "title", "description", "teacher", "teacher_email", "promotions", "promotion_labels",
                  "enrollment_count", "created_at"]
        read_only_fields = ["id", "created_at", "teacher_email", "enrollment_count"]

    def get_enrollment_count(self, obj):
        return User.objects.filter(role=User.Role.STUDENT).filter(
            Q(promotion__courses=obj) | Q(enrollments__course=obj)
        ).distinct().count()


class CourseMaterialSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = CourseMaterial
        fields = ["id", "filename", "file_type", "file_size", "created_at", "download_url"]
        read_only_fields = fields

    def get_download_url(self, obj):
        return f"/courses/{obj.course_id}/materials/{obj.id}/download/" if obj.original_file else None


class PromotionSerializer(serializers.ModelSerializer):
    filiere_name = serializers.CharField(source="filiere.name", read_only=True)
    label = serializers.SerializerMethodField()

    class Meta:
        model = Promotion
        fields = ["id", "name", "filiere", "filiere_name", "academic_year", "label"]
        read_only_fields = fields

    def get_label(self, obj):
        return str(obj)


class CourseMaterialUploadSerializer(serializers.Serializer):
    file = serializers.FileField()

    def validate_file(self, upload):
        filename = safe_filename(upload.name)
        extension = PurePosixPath(filename).suffix.lower()
        if extension not in SUPPORTED_EXTENSIONS:
            raise serializers.ValidationError(
                "Formats acceptés : PDF, DOCX, PPTX, TXT et images JPG, PNG, WEBP, TIFF ou BMP."
            )
        if upload.size > MAX_FILE_SIZE:
            raise serializers.ValidationError("La taille maximale d’un document est de 20 Mo.")
        return upload
