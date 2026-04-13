"""API tests: /api/auth/ (users)."""
import pytest
from rest_framework import status

from django.contrib.auth import get_user_model

User = get_user_model()


@pytest.mark.django_db
@pytest.mark.api
class TestUserAuthAPI:
    def test_me_requires_auth(self, api_client):
        r = api_client.get("/api/auth/me/")
        assert r.status_code == status.HTTP_401_UNAUTHORIZED

    def test_me_authenticated(self, authenticated_client):
        r = authenticated_client.get("/api/auth/me/")
        assert r.status_code == status.HTTP_200_OK
