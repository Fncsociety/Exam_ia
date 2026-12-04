import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
        ("courses", "0003_filiere_promotion_course_promotions"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="promotion",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="students", to="courses.promotion"),
        ),
    ]
