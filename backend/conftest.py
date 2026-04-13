"""
Root pytest configuration and shared fixtures.
"""
import os

import pytest

os.environ.setdefault("RUNNING_TESTS", "1")


@pytest.fixture
def user_factory():
    from apps.accounts.factories import UserFactory

    return UserFactory


def _jwt_client(api_client, user):
    from rest_framework_simplejwt.tokens import RefreshToken

    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    api_client.user = user
    return api_client


@pytest.fixture
def api_client():
    """DRF API client (unauthenticated)."""
    from rest_framework.test import APIClient

    return APIClient()


@pytest.fixture
def authenticated_client(api_client, user_factory):
    """DRF API client authenticated as a customer user."""
    user = user_factory()
    return _jwt_client(api_client, user)


@pytest.fixture
def admin_client(api_client, user_factory):
    """DRF API client authenticated as super_admin."""
    from apps.accounts.models import UserRole

    user = user_factory(role=UserRole.SUPER_ADMIN)
    return _jwt_client(api_client, user)


@pytest.fixture
def manager_client(api_client, user_factory):
    from apps.accounts.models import UserRole

    user = user_factory(role=UserRole.MANAGER)
    return _jwt_client(api_client, user)


@pytest.fixture
def receptionist_client(api_client, user_factory):
    from apps.accounts.models import UserRole

    user = user_factory(role=UserRole.RECEPTIONIST)
    return _jwt_client(api_client, user)


@pytest.fixture
def maintenance_client(api_client, user_factory):
    from apps.accounts.models import UserRole

    user = user_factory(role=UserRole.MAINTENANCE)
    return _jwt_client(api_client, user)


@pytest.fixture
def customer_client(authenticated_client):
    """Alias: default authenticated user is customer."""
    return authenticated_client
