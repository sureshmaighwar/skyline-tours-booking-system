"""Rate limiting: ensure throttle classes are attached (smoke)."""
import pytest
from unittest.mock import patch

from apps.accounts.views import RegisterView


@pytest.mark.security
def test_register_view_has_throttle_classes():
    assert RegisterView.throttle_classes
    assert len(RegisterView.throttle_classes) >= 1


@pytest.mark.django_db
@pytest.mark.security
def test_login_not_blocked_on_first_attempt(api_client):
    from django.contrib.auth import get_user_model

    User = get_user_model()
    User.objects.create_user(username="rl1", email="rl1@example.com", password="TestPass1!")
    with patch("apps.accounts.views.is_locked_out", return_value=False):
        r = api_client.post(
            "/api/auth/login/",
            {"email": "rl1@example.com", "password": "TestPass1!"},
            format="json",
        )
    assert r.status_code == 200
