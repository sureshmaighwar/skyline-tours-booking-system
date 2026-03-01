"""Unit tests for accounts models."""
import pytest
from django.contrib.auth import get_user_model
from apps.accounts.models import UserRole, AuthProvider, EmailVerificationToken, PasswordResetToken
from apps.accounts.factories import UserFactory

User = get_user_model()


@pytest.mark.django_db
class TestUserModel:
    def test_create_user(self):
        user = UserFactory(email="customer@example.com")
        assert user.pk is not None
        assert user.uuid is not None
        assert user.email == "customer@example.com"
        assert user.role == UserRole.CUSTOMER
        assert user.auth_provider == AuthProvider.EMAIL
        assert user.is_verified is False
        assert user.check_password("TestPass123!")

    def test_user_str(self):
        user = UserFactory(email="str@example.com")
        assert user.email in str(user) or user.username in str(user)

    def test_user_roles(self):
        for role in UserRole:
            user = UserFactory(role=role)
            assert user.role == role

    def test_auth_provider(self):
        user = UserFactory(auth_provider=AuthProvider.GOOGLE)
        assert user.auth_provider == AuthProvider.GOOGLE


@pytest.mark.django_db
class TestEmailVerificationToken:
    def test_create_token(self):
        user = UserFactory()
        token = EmailVerificationToken.objects.create(user=user, token="abc123")
        assert token.user_id == user.pk
        assert token.token == "abc123"


@pytest.mark.django_db
class TestPasswordResetToken:
    def test_create_and_use(self):
        user = UserFactory()
        token = PasswordResetToken.objects.create(user=user, token="reset-xyz")
        assert token.used is False
        token.used = True
        token.save()
        token.refresh_from_db()
        assert token.used is True
