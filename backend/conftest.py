"""
Root pytest configuration and shared fixtures.
"""
import os
import pytest

# Ensure test database is used (optional: use SQLite for speed)
os.environ.setdefault("RUNNING_TESTS", "1")


@pytest.fixture
def user_factory():
    from apps.accounts.factories import UserFactory
    return UserFactory


@pytest.fixture
def api_client():
    """DRF API client (unauthenticated)."""
    from rest_framework.test import APIClient
    return APIClient()


@pytest.fixture
def authenticated_client(api_client, user_factory):
    """DRF API client authenticated as a customer user."""
    user = user_factory()
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    api_client.user = user
    return api_client


@pytest.fixture
def admin_client(api_client, user_factory):
    """DRF API client authenticated as super_admin."""
    from apps.accounts.models import UserRole
    user = user_factory(role=UserRole.SUPER_ADMIN, is_staff=True, is_superuser=True)
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    api_client.user = user
    return api_client
