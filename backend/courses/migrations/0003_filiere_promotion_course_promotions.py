import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("courses", "0002_coursematerial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Filiere",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=120, unique=True)),
                ("code", models.CharField(max_length=20, unique=True)),
                ("active", models.BooleanField(default=True)),
            ],
            options={"ordering": ["name"], "verbose_name": "filière", "verbose_name_plural": "Filières"},
        ),
        migrations.CreateModel(
            name="Promotion",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=80)),
                ("academic_year", models.CharField(blank=True, max_length=20)),
                ("active", models.BooleanField(default=True)),
                ("filiere", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="promotions", to="courses.filiere")),
            ],
            options={"ordering": ["filiere__name", "name", "academic_year"], "verbose_name": "promotion", "verbose_name_plural": "Promotions"},
        ),
        migrations.AddConstraint(
            model_name="promotion",
            constraint=models.UniqueConstraint(fields=("name", "filiere", "academic_year"), name="unique_filiere_promotion_year"),
        ),
        migrations.AddField(
            model_name="course",
            name="promotions",
            field=models.ManyToManyField(blank=True, related_name="courses", to="courses.promotion"),
        ),
    ]
