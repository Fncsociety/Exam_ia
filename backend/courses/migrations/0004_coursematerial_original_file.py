import courses.models
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("courses", "0003_filiere_promotion_course_promotions")]

    operations = [
        migrations.AddField(
            model_name="coursematerial",
            name="original_file",
            field=models.FileField(blank=True, null=True, upload_to=courses.models.course_material_upload_path),
        ),
    ]
