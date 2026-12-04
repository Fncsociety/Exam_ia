import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

User = get_user_model()


@pytest.mark.django_db
def test_register_creates_student():
    client = APIClient()
    r = client.post("/api/auth/register/", {
        "email": "s1@test.com", "password": "Str0ngPass!", "full_name": "S1"
    })
    assert r.status_code == 201
    assert r.data["role"] == "student"


@pytest.mark.django_db
def test_me_requires_auth():
    client = APIClient()
    r = client.get("/api/auth/me/")
    assert r.status_code == 401


@pytest.mark.django_db
def test_student_cannot_list_users():
    user = User.objects.create_user(email="s@test.com", password="Str0ngPass!")
    client = APIClient()
    client.force_authenticate(user=user)
    r = client.get("/api/auth/users/")
    assert r.status_code == 403


@pytest.mark.django_db
def test_admin_can_create_user_with_role():
    admin = User.objects.create_user(email="admin@test.com", password="Str0ngPass!", role="admin")
    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.post("/api/auth/users/", {
        "email": "new.teacher@test.com",
        "full_name": "New Teacher",
        "role": "teacher",
        "password": "Str0ngPass!",
    }, format="json")

    assert response.status_code == 201
    assert User.objects.get(email="new.teacher@test.com").role == "teacher"


@pytest.mark.django_db
def test_admin_user_creation_requires_password():
    admin = User.objects.create_user(email="admin2@test.com", password="Str0ngPass!", role="admin")
    client = APIClient()
    client.force_authenticate(user=admin)

    response = client.post("/api/auth/users/", {
        "email": "missing.password@test.com",
        "role": "student",
    }, format="json")

    assert response.status_code == 400
    assert not User.objects.filter(email="missing.password@test.com").exists()
