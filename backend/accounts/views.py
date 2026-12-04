from django.contrib.auth import get_user_model
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied, ValidationError
from courses.models import Promotion
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .serializers import UserSerializer, RegisterSerializer
from .permissions import IsAdmin

User = get_user_model()


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)


class CompleteStudentPromotionView(APIView):
    def post(self, request):
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Cette action est réservée aux étudiants.")
        if request.user.promotion_id:
            raise ValidationError({"promotion": "La promotion du compte est déjà définie."})
        promotion_id = request.data.get("promotion")
        promotion = Promotion.objects.filter(pk=promotion_id, active=True, filiere__active=True).first()
        if not promotion:
            raise ValidationError({"promotion": "Choisissez une promotion active."})
        request.user.promotion = promotion
        request.user.save(update_fields=["promotion"])
        return Response(UserSerializer(request.user).data)


class UserListCreateView(generics.ListCreateAPIView):
    queryset = User.objects.all().order_by("email")
    serializer_class = UserSerializer
    permission_classes = [IsAdmin]


class UserDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsAdmin]


# Re-export pour urls.py
__all__ = [
    "RegisterView", "MeView", "UserListCreateView", "UserDetailView",
    "TokenObtainPairView", "TokenRefreshView",
]
