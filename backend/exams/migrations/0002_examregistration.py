import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("exams", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ExamRegistration",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("status", models.CharField(choices=[("pending", "En attente"), ("approved", "Approuvée"), ("rejected", "Refusée")], default="pending", max_length=12)),
                ("requested_at", models.DateTimeField(auto_now_add=True)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("exam", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="registrations", to="exams.exam")),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="reviewed_exam_registrations", to=settings.AUTH_USER_MODEL)),
                ("student", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="exam_registrations", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["status", "requested_at"], "verbose_name": "demande d’inscription à un examen", "verbose_name_plural": "Demandes d’inscription aux examens"},
        ),
        migrations.AddConstraint(
            model_name="examregistration",
            constraint=models.UniqueConstraint(fields=("exam", "student"), name="unique_exam_student_registration"),
        ),
    ]
