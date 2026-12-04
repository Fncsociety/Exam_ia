from django.conf import settings
from django.db import models
import uuid
from pathlib import PurePosixPath


class Filiere(models.Model):
    name = models.CharField(max_length=120, unique=True)
    code = models.CharField(max_length=20, unique=True)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "filière"
        verbose_name_plural = "Filières"

    def __str__(self):
        return self.name


class Promotion(models.Model):
    name = models.CharField(max_length=80)
    filiere = models.ForeignKey(Filiere, on_delete=models.PROTECT, related_name="promotions")
    academic_year = models.CharField(max_length=20, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["filiere__name", "name", "academic_year"]
        constraints = [models.UniqueConstraint(fields=["name", "filiere", "academic_year"], name="unique_filiere_promotion_year")]
        verbose_name = "promotion"
        verbose_name_plural = "Promotions"

    def __str__(self):
        label = f"{self.name} — {self.filiere.name}"
        return f"{label} ({self.academic_year})" if self.academic_year else label


def course_material_upload_path(instance, filename):
    safe_name = PurePosixPath(filename.replace("\\", "/")).name[:180]
    return f"course-materials/{instance.course_id}/{uuid.uuid4().hex}_{safe_name}"


class Course(models.Model):
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="courses_taught"
    )
    promotions = models.ManyToManyField(Promotion, related_name="courses", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "cours"
        verbose_name_plural = "Cours"

    def __str__(self):
        return self.title


class Enrollment(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="enrollments")
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="enrollments"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("course", "student")]
        verbose_name = "inscription"
        verbose_name_plural = "Inscriptions"


class CourseMaterial(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="materials")
    filename = models.CharField(max_length=255)
    file_type = models.CharField(max_length=10)
    file_size = models.PositiveBigIntegerField()
    original_file = models.FileField(upload_to=course_material_upload_path, null=True, blank=True)
    extracted_text = models.TextField()
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="uploaded_course_materials",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "support de cours"
        verbose_name_plural = "Supports de cours"

    def __str__(self):
        return self.filename

    def delete(self, *args, **kwargs):
        stored_file = self.original_file
        super().delete(*args, **kwargs)
        if stored_file:
            stored_file.delete(save=False)
