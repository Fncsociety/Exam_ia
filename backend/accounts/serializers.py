from rest_framework import serializers
from django.contrib.auth import get_user_model
from courses.models import Promotion

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, min_length=8)

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "role", "promotion", "password", "is_active"]
        read_only_fields = ["id", "is_active"]

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "Ce champ est requis."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(min_length=8)
    full_name = serializers.CharField(required=False, allow_blank=True)
    promotion = serializers.PrimaryKeyRelatedField(queryset=Promotion.objects.filter(active=True))

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("Email déjà utilisé.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(role=User.Role.STUDENT, **validated_data)
