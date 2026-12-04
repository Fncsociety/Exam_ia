from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "admin"


class IsTeacherOrAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in ("teacher", "admin")


class IsOwnerTeacherOrAdmin(BasePermission):
    """Pour les objets qui exposent un champ `teacher` ou `course.teacher`."""
    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.role == "admin":
            return True
        teacher = getattr(obj, "teacher", None) or getattr(getattr(obj, "course", None), "teacher", None)
        return teacher_id_is(teacher, user)


def teacher_id_is(teacher, user):
    if teacher is None:
        return False
    teacher_id = getattr(teacher, "id", teacher)
    return teacher_id == user.id
