from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ("email",)
    list_display = ("email", "full_name", "role", "promotion", "is_active")
    list_filter = ("role", "promotion", "is_active")
    search_fields = ("email", "full_name", "promotion__name", "promotion__filiere__name")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Infos", {"fields": ("full_name", "role", "promotion", "is_active", "is_staff", "is_superuser")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "password1", "password2", "role")}),
    )
