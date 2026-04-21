"""
OAuth API tests — Google (id_token + access_token) and Facebook (access_token).
Uses mocks for Google verify and python-social-auth backends; exercises rate limit + audit log.
"""
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import AuthProvider, OAuthLoginLog

User = get_user_model()


def _strong_password():
    return "TestPass1!"


@override_settings(
    GOOGLE_OAUTH_CLIENT_ID="test-google-client-id.apps.googleusercontent.com",
    SOCIAL_AUTH_GOOGLE_OAUTH2_KEY="test-google-client-id.apps.googleusercontent.com",
    SOCIAL_AUTH_GOOGLE_OAUTH2_SECRET="secret",
    SOCIAL_AUTH_FACEBOOK_KEY="+201221232504",
    SOCIAL_AUTH_FACEBOOK_SECRET="fbsecret",
)
class GoogleOAuthApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_google_id_token_creates_new_user(self):
        with patch("google.oauth2.id_token.verify_oauth2_token") as verify:
            verify.return_value = {"email": "newuser@gmail.com", "name": "New User"}
            response = self.client.post(
                "/api/auth/google/",
                {"id_token": "fake.jwt.token"},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("success"))
        self.assertIn("access", response.data)
        self.assertTrue(User.objects.filter(email="newuser@gmail.com").exists())
        u = User.objects.get(email="newuser@gmail.com")
        self.assertTrue(u.is_verified)
        self.assertEqual(u.auth_provider, AuthProvider.GOOGLE.value)

    def test_google_id_token_existing_user(self):
        User.objects.create_user(
            username="existing_g",
            email="existing@gmail.com",
            password=_strong_password(),
            first_name="Ex",
            last_name="isting",
        )
        with patch("google.oauth2.id_token.verify_oauth2_token") as verify:
            verify.return_value = {"email": "existing@gmail.com", "name": "Ex Isting"}
            response = self.client.post(
                "/api/auth/google/",
                {"id_token": "fake.jwt.token"},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("success"))
        self.assertEqual(User.objects.filter(email="existing@gmail.com").count(), 1)

    def test_google_id_token_invalid(self):
        with patch("google.oauth2.id_token.verify_oauth2_token") as verify:
            verify.side_effect = ValueError("bad token")
            response = self.client.post(
                "/api/auth/google/",
                {"id_token": "invalid"},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data.get("success"))

    @patch("apps.accounts.views.load_strategy")
    @patch("apps.accounts.views.load_backend")
    def test_google_access_token_success(self, mock_load_backend, mock_load_strategy):
        user = User.objects.create_user(
            username="acc_g",
            email="access@gmail.com",
            password=_strong_password(),
        )
        backend = MagicMock()
        backend.do_auth = MagicMock(return_value=user)
        mock_load_backend.return_value = backend
        mock_load_strategy.return_value = MagicMock()

        response = self.client.post(
            "/api/auth/google/",
            {"access_token": "fake_google_access"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("success"))

    @patch("apps.accounts.views.load_strategy")
    @patch("apps.accounts.views.load_backend")
    def test_google_access_token_invalid(self, mock_load_backend, mock_load_strategy):
        from social_core.exceptions import AuthTokenError

        backend = MagicMock()
        backend.do_auth = MagicMock(side_effect=AuthTokenError("bad"))
        mock_load_backend.return_value = backend
        mock_load_strategy.return_value = MagicMock()

        response = self.client.post(
            "/api/auth/google/",
            {"access_token": "invalid_token"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data.get("success"))

    def test_google_audit_log_success(self):
        with patch("google.oauth2.id_token.verify_oauth2_token") as verify:
            verify.return_value = {"email": "audit@gmail.com", "name": "Audit"}
            self.client.post(
                "/api/auth/google/",
                {"id_token": "fake.jwt.token"},
                format="json",
            )
        self.assertTrue(
            OAuthLoginLog.objects.filter(provider="google", success=True).exists()
        )


@override_settings(
    SOCIAL_AUTH_FACEBOOK_KEY="+201221232504",
    SOCIAL_AUTH_FACEBOOK_SECRET="fbsecret",
)
class FacebookOAuthApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    @patch("apps.accounts.views.load_strategy")
    @patch("apps.accounts.views.load_backend")
    def test_facebook_creates_user_via_do_auth(self, mock_load_backend, mock_load_strategy):
        """Backend returns a new user object (as social-auth would after pipeline)."""
        u = User.objects.create_user(
            username="fb_new",
            email="fbuser@gmail.com",
            password=_strong_password(),
        )
        u.auth_provider = AuthProvider.FACEBOOK.value
        u.save(update_fields=["auth_provider"])

        backend = MagicMock()
        backend.do_auth = MagicMock(return_value=u)
        mock_load_backend.return_value = backend
        mock_load_strategy.return_value = MagicMock()

        response = self.client.post(
            "/api/auth/facebook/",
            {"access_token": "fake_facebook_token"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("success"))

    @patch("apps.accounts.views.load_strategy")
    @patch("apps.accounts.views.load_backend")
    def test_facebook_invalid_token(self, mock_load_backend, mock_load_strategy):
        from social_core.exceptions import AuthTokenError

        backend = MagicMock()
        backend.do_auth = MagicMock(side_effect=AuthTokenError("bad"))
        mock_load_backend.return_value = backend
        mock_load_strategy.return_value = MagicMock()

        response = self.client.post(
            "/api/auth/facebook/",
            {"access_token": "invalid_token"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data.get("success"))


@override_settings(
    GOOGLE_OAUTH_CLIENT_ID="test-google-client-id.apps.googleusercontent.com",
    # ``RateLimitMiddleware`` also enforces 10/min on /api/auth/* and returns JsonResponse
    # before the view — disable it here so we exercise ``check_oauth_rate_limit`` in the view.
    RATE_LIMITING_ENABLED=False,
)
class OAuthRateLimitTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    @patch("apps.accounts.views.GoogleOAuthView.throttle_classes", [])
    @patch("google.oauth2.id_token.verify_oauth2_token")
    def test_google_rate_limit_429(self, verify):
        # DRF AuthAnonThrottle is also 10/m — without an empty throttle_classes the 11th
        # request would be blocked in dispatch (JsonResponse), not by check_oauth_rate_limit.
        verify.return_value = {"email": "rl@gmail.com", "name": "R L"}
        url = "/api/auth/google/"
        body = {"id_token": "t"}
        for _ in range(10):
            r = self.client.post(url, body, format="json")
            self.assertEqual(r.status_code, status.HTTP_200_OK, r.content)
        r11 = self.client.post(url, body, format="json")
        self.assertEqual(r11.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertFalse(r11.data.get("success"))
