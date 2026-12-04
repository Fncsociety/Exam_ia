from django.contrib import admin
from .models import Course, Enrollment, Filiere, Promotion, CourseMaterial

@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("title", "teacher", "created_at")
    list_filter = ("promotions",)
    search_fields = ("title", "teacher__email")
    filter_horizontal = ("promotions",)

admin.site.register(Enrollment)
admin.site.register(Filiere)
admin.site.register(Promotion)
admin.site.register(CourseMaterial)
