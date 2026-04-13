"""Serializer tests for accounts app."""
import pytest

from apps.accounts.serializers import UserSerializer, LoginSerializer
from apps.accounts.factories import UserFactory


@pytest.mark.django_db
class TestUserSerializer:
    def test_output_shape(self):
        u = UserFactory(email="serial@example.com")
        ser = UserSerializer(u)
        assert ser.data["email"] == "serial@example.com"
        assert "username" in ser.data


@pytest.mark.django_db
class TestLoginSerializer:
    def test_valid(self, user_factory):
        user_factory(email="a@b.com", password="secret123")
        ser = LoginSerializer(
            data={"email": "a@b.com", "password": "secret123"},
            context={"request": None},
        )
        assert ser.is_valid()
        assert ser.validated_data["user"].email == "a@b.com"

    def test_invalid_email(self):
        ser = LoginSerializer(data={"email": "not-an-email", "password": "x"})
        assert not ser.is_valid()
