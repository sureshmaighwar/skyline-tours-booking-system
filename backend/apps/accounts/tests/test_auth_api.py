"""
Accounts app tests - authentication API.
"""
from copy import deepcopy
from unittest.mock import ANY, patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import UserRole, AuthProvider
from apps.accounts.utils import create_email_verification_token, create_password_reset_token

User = get_user_model()

_rf_relaxed = deepcopy(settings.REST_FRAMEWORK)
_rf_relaxed["DEFAULT_THROTTLE_RATES"] = {k: "100000/m" for k in _rf_relaxed["DEFAULT_THROTTLE_RATES"]}


@override_settings(
    REST_FRAMEWORK=_rf_relaxed,
    # ``RateLimitMiddleware`` caps /api/auth/* at 10/min per IP; full suite exceeds that before DRF runs.
    RATE_LIMITING_ENABLED=False,
)
class AuthAPITestCase(APITestCase):
    """Relax throttles + middleware limits so ``manage.py test`` (``config.settings``) does not return 429."""

    def setUp(self):
        super().setUp()
        # DRF throttles use cache; reset between tests. Subclasses must call super().setUp() if they override setUp.
        cache.clear()


def _strong_password():
    return "TestPass1!"


class RegisterViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.url = "/api/auth/register/"

    @patch("apps.accounts.views.account_tasks.send_verification_email.delay")
    def test_register_success(self, mock_send):
        data = {
            "username": "jane",
            "email": "jane@example.com",
            "password": _strong_password(),
            "password_confirm": _strong_password(),
            "first_name": "Jane",
            "last_name": "Doe",
            "phone": "+16502530000",
            "role": UserRole.CUSTOMER,
        }
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        payload = response.data
        user_block = payload.get("data", payload).get("user") if isinstance(payload.get("data"), dict) else payload.get("user")
        if user_block is None and isinstance(payload.get("data"), dict):
            user_block = payload["data"].get("user")
        self.assertIsNotNone(user_block)
        self.assertEqual(user_block["email"], "jane@example.com")
        self.assertTrue(User.objects.filter(email="jane@example.com").exists())
        mock_send.assert_called_once()

    def test_register_duplicate_email_fails(self):
        User.objects.create_user(
            username="existing",
            email="existing@example.com",
            password="OldPass1!",
        )
        data = {
            "username": "other",
            "email": "existing@example.com",
            "password": _strong_password(),
            "password_confirm": _strong_password(),
            "firstname": "A",
            "lastname": "B",
        }
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_duplicate_phone_fails(self):
        User.objects.create_user(
            username="hasphone",
            email="hasphone@example.com",
            password=_strong_password(),
            phone="+12025550123",
        )
        data = {
            "username": "otherphone",
            "email": "otherphone@example.com",
            "password": _strong_password(),
            "password_confirm": _strong_password(),
            "firstname": "N",
            "lastname": "ew",
            "mobile": "+12025550123",
        }
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        errs = response.data.get("errors") or {}
        self.assertIn("mobile", errs)

    def test_register_weak_password_fails(self):
        data = {
            "username": "u",
            "email": "u@example.com",
            "password": "weak",
            "password_confirm": "weak",
            "firstname": "U",
            "lastname": "Ser",
        }
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class LoginViewTests(AuthAPITestCase):
    def setUp(self):
        self.url = "/api/auth/login/"
        self.user = User.objects.create_user(
            username="logintest",
            email="login@example.com",
            password=_strong_password(),
        )

    def test_login_success(self):
        response = self.client.post(
            self.url,
            {"email": "login@example.com", "password": _strong_password()},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertIn("user", response.data)

    def test_login_invalid_password(self):
        response = self.client.post(
            self.url,
            {"email": "login@example.com", "password": "WrongPass1!"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_nonexistent_email(self):
        response = self.client.post(
            self.url,
            {"email": "nobody@example.com", "password": _strong_password()},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch("apps.accounts.views._queue_password_reset_email")
    def test_login_booking_com_unverified_requires_password_reset(self, mock_queue):
        pwd = _strong_password()
        u = User.objects.create_user(
            username="bcguest",
            email="guest.booking123@booking.com",
            password=pwd,
        )
        u.auth_provider = AuthProvider.BOOKING_COM.value
        u.is_verified = False
        u.save(update_fields=["auth_provider", "is_verified"])
        response = self.client.post(
            self.url,
            {"email": u.email, "password": pwd},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("requires_password_reset"))
        self.assertNotIn("access", response.data)
        mock_queue.assert_called_once_with(u.pk, ANY, is_booking_com_import=True)


class LogoutViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.url = "/api/auth/logout/"
        self.user = User.objects.create_user(
            username="logouttest",
            email="logout@example.com",
            password=_strong_password(),
        )
        refresh = RefreshToken.for_user(self.user)
        self.refresh_str = str(refresh)
        self.access_str = str(refresh.access_token)

    def test_logout_blacklist(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.access_str}")
        response = self.client.post(
            self.url,
            {"refresh": self.refresh_str},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # After blacklist, refresh should be invalid
        response2 = self.client.post(
            "/api/auth/token/refresh/",
            {"refresh": self.refresh_str},
            format="json",
        )
        self.assertEqual(response2.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_missing_refresh(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post(self.url, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class TokenRefreshViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.url = "/api/auth/token/refresh/"
        self.user = User.objects.create_user(
            username="refreshtest",
            email="refresh@example.com",
            password=_strong_password(),
        )
        refresh = RefreshToken.for_user(self.user)
        self.refresh_str = str(refresh)

    def test_refresh_success(self):
        response = self.client.post(
            self.url,
            {"refresh": self.refresh_str},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)


class MeViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.url = "/api/auth/me/"
        self.user = User.objects.create_user(
            username="metest",
            email="me@example.com",
            password=_strong_password(),
            first_name="Me",
            last_name="User",
        )

    def test_me_requires_auth(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_get_success(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["data"]["email"], "me@example.com")

    def test_me_put_update(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.put(
            self.url,
            {"firstname": "Updated", "mobile": "+16502530001"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Updated")
        self.assertEqual(self.user.phone, "+16502530001")


class ChangePasswordViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.url = "/api/auth/change-password/"
        self.user = User.objects.create_user(
            username="pwtest",
            email="pw@example.com",
            password=_strong_password(),
        )

    def test_change_password_success(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.put(
            self.url,
            {
                "current_password": _strong_password(),
                "new_password": "NewPass2!",
                "new_password_confirm": "NewPass2!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewPass2!"))

    def test_change_password_wrong_current(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.put(
            self.url,
            {
                "current_password": "WrongPass1!",
                "new_password": "NewPass2!",
                "new_password_confirm": "NewPass2!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class PasswordResetViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(
            username="resetuser",
            email="reset@example.com",
            password=_strong_password(),
        )

    @patch("apps.accounts.views.account_tasks.send_password_reset_email.delay")
    def test_forgot_password_sends_email(self, mock_send):
        response = self.client.post(
            "/api/auth/forgot-password/",
            {"email": "reset@example.com"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mock_send.assert_called_once()

    def test_reset_confirm_success(self):
        token = create_password_reset_token(self.user)
        response = self.client.post(
            "/api/auth/reset-password/confirm/",
            {
                "token": token,
                "new_password": "BrandNew3!",
                "new_password_confirm": "BrandNew3!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("BrandNew3!"))
        self.assertTrue(self.user.is_verified)

    def test_reset_confirm_sets_email_provider_for_booking_com(self):
        u = User.objects.create_user(
            username="bcomuser",
            email="bcom@booking.com",
            password=_strong_password(),
        )
        u.auth_provider = AuthProvider.BOOKING_COM.value
        u.is_verified = False
        u.save(update_fields=["auth_provider", "is_verified"])
        token = create_password_reset_token(u)
        response = self.client.post(
            "/api/auth/reset-password/confirm/",
            {
                "token": token,
                "new_password": "BrandNew3!",
                "new_password_confirm": "BrandNew3!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        u.refresh_from_db()
        self.assertEqual(u.auth_provider, AuthProvider.EMAIL.value)
        self.assertTrue(u.is_verified)

    def test_reset_confirm_invalid_token(self):
        response = self.client.post(
            "/api/auth/reset-password/confirm/",
            {
                "token": "invalid-token-xyz",
                "new_password": "BrandNew3!",
                "new_password_confirm": "BrandNew3!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class VerifyEmailViewTests(AuthAPITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="verifyuser",
            email="verify@example.com",
            password=_strong_password(),
        )
        self.user.is_verified = False
        self.user.save()

    def test_verify_email_success(self):
        token = create_email_verification_token(self.user)
        response = self.client.post(
            "/api/auth/verify-email/",
            {"token": token},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_verified)

    def test_verify_email_invalid_token(self):
        response = self.client.post(
            "/api/auth/verify-email/",
            {"token": "invalid-token"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class ResendVerificationViewTests(AuthAPITestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(
            username="resendverify",
            email="resend@example.com",
            password=_strong_password(),
        )
        self.user.is_verified = False
        self.user.save()

    @patch("apps.accounts.views.account_tasks.send_verification_email.delay")
    def test_resend_verification_queues_email(self, mock_delay):
        response = self.client.post(
            "/api/auth/resend-verification/",
            {"email": self.user.email},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("success"))
        mock_delay.assert_called_once()

    def test_resend_verification_unknown_email_still_200(self):
        response = self.client.post(
            "/api/auth/resend-verification/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("success"))

    @patch("apps.accounts.views.account_tasks.send_verification_email.delay")
    def test_resend_verification_verified_user_no_queue(self, mock_delay):
        self.user.is_verified = True
        self.user.save()
        response = self.client.post(
            "/api/auth/resend-verification/",
            {"email": self.user.email},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mock_delay.assert_not_called()
