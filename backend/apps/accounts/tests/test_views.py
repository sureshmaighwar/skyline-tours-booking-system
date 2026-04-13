"""API tests for accounts app."""
import pytest
from unittest.mock import patch
from rest_framework import status
from apps.accounts.factories import UserFactory


@pytest.mark.django_db
class TestRegister:
    def test_register_success(self, api_client):
        data = {
            "username": "newuser",
            "email": "newuser@example.com",
            "password": "SecurePass123!",
            "password_confirm": "SecurePass123!",
            "first_name": "New",
            "last_name": "User",
        }
        with patch("apps.accounts.views.account_tasks.send_verification_email.delay"):
            with patch("apps.emails.tasks.send_welcome_email.delay"):
                resp = api_client.post("/api/auth/register/", data, format="json")
        assert resp.status_code == status.HTTP_201_CREATED
        assert "user" in resp.data
        assert resp.data["user"]["email"] == "newuser@example.com"

    def test_register_duplicate_email(self, api_client):
        UserFactory(email="existing@example.com")
        data = {
            "username": "other",
            "email": "existing@example.com",
            "password": "SecurePass123!",
            "password_confirm": "SecurePass123!",
            "firstname": "X",
            "lastname": "Y",
        }
        resp = api_client.post("/api/auth/register/", data, format="json")
        assert resp.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestLogin:
    def test_login_success(self, api_client, user_factory):
        user_factory(email="login@example.com", password="Pass123!")
        resp = api_client.post("/api/auth/login/", {"email": "login@example.com", "password": "Pass123!"}, format="json")
        assert resp.status_code == status.HTTP_200_OK
        assert "access" in resp.data
        assert "refresh" in resp.data
        assert "user" in resp.data

    def test_login_invalid_password(self, api_client, user_factory):
        user_factory(email="bad@example.com")
        resp = api_client.post("/api/auth/login/", {"email": "bad@example.com", "password": "WrongPass!"}, format="json")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
class TestMe:
    def test_me_unauthorized(self, api_client):
        resp = api_client.get("/api/auth/me/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_me_success(self, authenticated_client):
        resp = authenticated_client.get("/api/auth/me/")
        assert resp.status_code == status.HTTP_200_OK
        assert "data" in resp.data
        assert "email" in resp.data["data"]


@pytest.mark.django_db
class TestLogout:
    def test_logout_requires_auth(self, api_client):
        resp = api_client.post("/api/auth/logout/", {"refresh": "invalid"}, format="json")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_logout_success(self, authenticated_client):
        from rest_framework_simplejwt.tokens import RefreshToken
        user = authenticated_client.user
        refresh = RefreshToken.for_user(user)
        resp = authenticated_client.post("/api/auth/logout/", {"refresh": str(refresh)}, format="json")
        assert resp.status_code in (status.HTTP_200_OK, status.HTTP_204_NO_CONTENT)
