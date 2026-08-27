"""
Accounts app API views - registration, login, logout, OAuth, verification, password reset.
"""
import logging
import threading
from django.conf import settings
from django.contrib.auth import get_user_model, authenticate
from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import AuthProvider
from .serializers import (
    ChangePasswordSerializer,
    EmailVerificationSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    ProfileSerializer,
    RegisterSerializer,
    user_auth_dict,
)
from .utils import (
    create_email_verification_token,
    verify_email_token,
    create_password_reset_token,
    consume_password_reset_token,
)
from .oauth_audit import log_oauth_attempt
from .throttling import (
    AuthAnonThrottle,
    AuthUserThrottle,
    PasswordResetThrottle,
    check_oauth_rate_limit,
    oauth_client_ip,
    record_failed_login,
    clear_failed_logins,
    is_locked_out,
)
from . import tasks as account_tasks

try:
    from social_core.exceptions import AuthTokenError
except ImportError:  # pragma: no cover
    from social_core.exceptions import AuthException as AuthTokenError
from social_core.exceptions import AuthException, MissingBackend
from social_django.utils import load_backend, load_strategy

User = get_user_model()
logger = logging.getLogger(__name__)
security_logger = logging.getLogger("security")


def _queue_verification_email(user_id: int, token: str) -> None:
    """Queue verification email; fallback to thread if Celery broker unavailable."""
    try:
        account_tasks.send_verification_email.delay(user_id, token)
    except Exception:
        def _run():
            try:
                account_tasks.send_verification_email.apply(args=(user_id, token))
            except Exception as e:
                logger.warning("Verification email failed for user_id=%s: %s", user_id, e)

        threading.Thread(target=_run, daemon=True).start()


def _queue_password_reset_email(user_id: int, token: str, *, is_booking_com_import: bool = False) -> None:
    try:
        account_tasks.send_password_reset_email.delay(user_id, token, is_booking_com_import=is_booking_com_import)
    except Exception:
        def _run():
            try:
                account_tasks.send_password_reset_email.apply(
                    args=(user_id, token),
                    kwargs={"is_booking_com_import": is_booking_com_import},
                )
            except Exception as e:
                logger.warning("Password reset email failed for user_id=%s: %s", user_id, e)

        threading.Thread(target=_run, daemon=True).start()


def _oauth_error_response(detail: str, status_code, *, provider: str, request, user=None, log_message: str | None = None):
    log_oauth_attempt(
        provider,
        request,
        user=user,
        success=False,
        error_message=log_message or detail[:500],
    )
    return Response({"success": False, "detail": detail}, status=status_code)


def _oauth_rate_limit_response(provider: str, request):
    return _oauth_error_response(
        "Too many OAuth attempts. Please try again later.",
        status.HTTP_429_TOO_MANY_REQUESTS,
        provider=provider,
        request=request,
        log_message="rate_limited",
    )


def get_tokens_for_user(user, message=None):
    """Return access + refresh JWT and schema-aligned user dict."""
    refresh = RefreshToken.for_user(user)
    access = str(refresh.access_token)
    refresh_s = str(refresh)
    u = user_auth_dict(user)
    out = {
        "success": True,
        "refresh": refresh_s,
        "access": access,
        "user": u,
        "data": {
            "user": u,
            "tokens": {"access": access, "refresh": refresh_s},
        },
    }
    if message:
        out["message"] = message
    return out


class RegisterView(APIView):
    """POST /register - create user, send verification email via Celery."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        if not ser.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": ser.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        # One atomic unit: if JWT/profile serialization fails, roll back user + verification row
        # so the client never sees "network error" while a stray account was created.
        try:
            with transaction.atomic():
                user = ser.save()
                token = create_email_verification_token(user)
                refresh = RefreshToken.for_user(user)
                access = str(refresh.access_token)
                refresh_s = str(refresh)
                u = user_auth_dict(user)
                profile = ProfileSerializer(user).data
                payload = {
                    "success": True,
                    "message": "Registration successful. Please check your email for verification.",
                    "access": access,
                    "refresh": refresh_s,
                    "user": u,
                    "data": {
                        "user": profile,
                        "email": user.email,
                        "tokens": {"access": access, "refresh": refresh_s},
                    },
                }
                if getattr(settings, "DEBUG", False):
                    payload["data"] = {**payload["data"], "verification_token": token}
        except IntegrityError:
            logger.warning("Registration integrity error (duplicate email/username)", exc_info=True)
            return Response(
                {
                    "success": False,
                    "message": "An account with this email already exists.",
                    "errors": {
                        "email": ["An account with this email already exists. Please sign in instead."],
                    },
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as e:
            logger.exception("Registration failed after validation: %s", e)
            return Response(
                {
                    "success": False,
                    "message": "Registration could not be completed. Please try again in a moment.",
                    "errors": {"non_field_errors": ["Server error during sign-up. Please try again."]},
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        # Queue emails after commit; failures must not change HTTP outcome
        try:
            _queue_verification_email(user.pk, token)
            self._send_welcome_email(user.pk)
        except Exception as e:
            logger.warning("Registration emails could not be sent for user %s: %s", user.pk, e, exc_info=True)
        return Response(payload, status=status.HTTP_201_CREATED)

    def _send_welcome_email(self, user_id):
        """Queue welcome email. If broker is down, run in thread so response is not blocked."""
        try:
            from apps.emails.tasks import send_welcome_email
            send_welcome_email.delay(user_id)
        except Exception:
            def _run():
                try:
                    from apps.emails.tasks import send_welcome_email
                    send_welcome_email.apply(args=(user_id,))
                except Exception as e:
                    logger.warning("Welcome email failed for user_id=%s: %s", user_id, e)
            threading.Thread(target=_run, daemon=True).start()


class LoginView(APIView):
    """POST /login - email/password, return JWT; account lockout after 5 failures."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        email_probe = (request.data.get("email") or "").strip().lower()
        if email_probe and is_locked_out(email_probe):
            return Response(
                {
                    "success": False,
                    "detail": "Account temporarily locked due to too many failed attempts. Try again later.",
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        ser = LoginSerializer(data=request.data, context={"request": request})
        if not ser.is_valid():
            if email_probe:
                record_failed_login(email_probe)
            return Response(
                {"success": False, "errors": ser.errors},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        user = ser.validated_data["user"]
        email = ser.validated_data["email_normalized"]
        clear_failed_logins(email)
        ap = getattr(user, "auth_provider", None) or AuthProvider.EMAIL.value
        if ap == AuthProvider.BOOKING_COM.value and not getattr(user, "is_verified", False):
            reset_token = create_password_reset_token(user)
            try:
                _queue_password_reset_email(user.pk, reset_token, is_booking_com_import=True)
            except Exception as e:
                logger.warning("Password reset email could not be queued for user %s: %s", user.pk, e)
            return Response(
                {
                    "success": False,
                    "requires_password_reset": True,
                    "message": (
                        "Please set a new password to access your account. "
                        "A password reset link has been sent to your email."
                    ),
                    "email": user.email,
                },
                status=status.HTTP_200_OK,
            )
        return Response(
            get_tokens_for_user(user, message="Login successful"),
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """POST /logout - blacklist refresh token."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [AuthUserThrottle]

    def post(self, request):
        refresh = request.data.get("refresh")
        if not refresh:
            return Response(
                {"detail": "Refresh token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh)
            token.blacklist()
        except Exception:
            return Response(
                {"detail": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"message": "Logged out successfully."})


class MeView(APIView):
    """GET /me - current user; PUT/PATCH /me - update profile."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [AuthUserThrottle]

    def get(self, request):
        ser = ProfileSerializer(request.user)
        return Response({"success": True, "data": ser.data})

    def put(self, request):
        ser = ProfileSerializer(request.user, data=request.data, partial=True)
        if not ser.is_valid():
            return Response(
                {"success": False, "errors": ser.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser.save()
        return Response(
            {
                "success": True,
                "data": ser.data,
                "message": "Profile updated successfully.",
            }
        )

    def patch(self, request):
        ser = ProfileSerializer(request.user, data=request.data, partial=True)
        if not ser.is_valid():
            return Response(
                {"success": False, "errors": ser.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser.save()
        return Response(
            {
                "success": True,
                "data": ser.data,
                "message": "Profile updated successfully.",
            }
        )


class ChangePasswordView(APIView):
    """PUT /change-password - change password for authenticated user."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [AuthUserThrottle]

    def put(self, request):
        ser = ChangePasswordSerializer(
            data=request.data,
            context={"request": request},
        )
        ser.is_valid(raise_exception=True)
        request.user.set_password(ser.validated_data["new_password"])
        request.user.save(update_fields=["password_hash"])
        return Response({"message": "Password has been changed."})


class VerifyEmailView(APIView):
    """POST /verify-email - verify email using token from link."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        ser = EmailVerificationSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = verify_email_token(ser.validated_data["token"])
        if not user:
            return Response(
                {"detail": "Invalid or expired verification token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "message": "Email verified.",
                "success": True,
                "data": {"user": ProfileSerializer(user).data},
            }
        )


class ResendVerificationView(APIView):
    """
    POST /resend-verification - queue a new verification email for an unverified account.
    Same privacy pattern as forgot-password: uniform 200 response (no email enumeration).
    """

    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        ser = PasswordResetRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data["email"].lower().strip()
        payload = {
            "success": True,
            "message": "If an account exists with this email and is not yet verified, a verification link has been sent.",
        }
        try:
            user = User.objects.get(email__iexact=email)
        except User.DoesNotExist:
            return Response(payload, status=status.HTTP_200_OK)
        if getattr(user, "is_verified", False):
            return Response(payload, status=status.HTTP_200_OK)
        token = create_email_verification_token(user)
        try:
            _queue_verification_email(user.pk, token)
        except Exception as e:
            logger.warning("Resend verification email could not be queued for user %s: %s", user.pk, e, exc_info=True)
        return Response(payload, status=status.HTTP_200_OK)


class PasswordResetRequestView(APIView):
    """POST /forgot-password - send reset email via Celery."""
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        ser = PasswordResetRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data["email"].lower()
        payload = {
            "message": "If an account exists with this email, a reset link has been sent."
        }
        try:
            user = User.objects.get(email__iexact=email)
        except User.DoesNotExist:
            return Response(payload, status=status.HTTP_200_OK)
        token = create_password_reset_token(user)
        is_booking = getattr(user, "auth_provider", None) == AuthProvider.BOOKING_COM.value
        account_tasks.send_password_reset_email.delay(user.pk, token, is_booking_com_import=is_booking)
        if getattr(settings, "DEBUG", False):
            payload["reset_token"] = token
        return Response(payload, status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    """POST /reset-password/confirm - set new password using token."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        ser = PasswordResetConfirmSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = consume_password_reset_token(ser.validated_data["token"])
        if not user:
            return Response(
                {"detail": "Invalid or expired reset token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(ser.validated_data["new_password"])
        update_fields = ["password_hash"]
        if getattr(user, "auth_provider", None) == AuthProvider.BOOKING_COM.value:
            user.auth_provider = AuthProvider.EMAIL.value
            update_fields.append("auth_provider")
        user.is_verified = True
        update_fields.append("is_verified")
        user.save(update_fields=update_fields)
        return Response({"message": "Password has been reset."})


def _get_or_create_oauth_user(email, name=None, provider=AuthProvider.EMAIL):
    """Get or create user by email for OAuth (id_token / legacy paths); link by email, set auth_provider."""
    email = (email or "").lower().strip()
    if not email:
        return None
    prov_val = provider.value if isinstance(provider, AuthProvider) else provider
    try:
        user = User.objects.get(email__iexact=email)
        if name:
            parts = name.strip().split(None, 1)
            fn = parts[0] if parts else ""
            ln = parts[1] if len(parts) > 1 else ""
            if not (user.first_name or user.last_name):
                user.first_name = fn
                user.last_name = ln
                user.save(update_fields=["first_name", "last_name"])
        if provider != AuthProvider.EMAIL:
            user.auth_provider = prov_val
            user.is_verified = True
            user.save(update_fields=["auth_provider", "is_verified"])
        return user
    except User.DoesNotExist:
        parts = (name or "").strip().split(None, 1)
        first_name = parts[0] if parts else ""
        last_name = parts[1] if len(parts) > 1 else ""
        username = email.replace("@", "_").replace(".", "_")[:150]
        user = User.objects.create_user(
            username=username,
            email=email,
            password=None,
            first_name=first_name,
            last_name=last_name,
            is_verified=True,
        )
        if provider != AuthProvider.EMAIL:
            user.auth_provider = prov_val
            user.save(update_fields=["auth_provider"])
        return user


class GoogleOAuthView(APIView):
    """POST /google — id_token (mobile verify) or access_token (social-auth pipeline + JWT)."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        ip_key = oauth_client_ip(request) or "unknown"
        if not check_oauth_rate_limit(f"google:{ip_key}"):
            return _oauth_rate_limit_response("google", request)

        id_token_raw = request.data.get("id_token")
        access_token = request.data.get("access_token")
        if id_token_raw and not access_token:
            return self._post_id_token(request, id_token_raw)
        token = access_token or id_token_raw
        if not token:
            return _oauth_error_response(
                "id_token or access_token is required.",
                status.HTTP_400_BAD_REQUEST,
                provider="google",
                request=request,
                log_message="missing_token",
            )
        return self._post_access_token(request, token)

    def _post_id_token(self, request, id_token_raw):
        security_logger.info("oauth_google_id_token_attempt")
        try:
            from google.oauth2 import id_token
            from google.auth.transport import requests as google_requests

            client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", None)
            if not client_id:
                return _oauth_error_response(
                    "Google OAuth is not configured.",
                    status.HTTP_501_NOT_IMPLEMENTED,
                    provider="google",
                    request=request,
                    log_message="not_configured",
                )
            idinfo = id_token.verify_oauth2_token(
                id_token_raw,
                google_requests.Request(),
                client_id,
            )
            email = idinfo.get("email")
            name = idinfo.get("name")
        except Exception as e:
            logger.warning("Google id_token verification failed: %s", e)
            return _oauth_error_response(
                "Invalid Google token.",
                status.HTTP_401_UNAUTHORIZED,
                provider="google",
                request=request,
                log_message="invalid_id_token",
            )
        user = _get_or_create_oauth_user(email, name=name, provider=AuthProvider.GOOGLE)
        if not user:
            return _oauth_error_response(
                "Email not provided by Google.",
                status.HTTP_400_BAD_REQUEST,
                provider="google",
                request=request,
                log_message="no_email",
            )
        if not user.is_active:
            return _oauth_error_response(
                "User account is disabled.",
                status.HTTP_401_UNAUTHORIZED,
                provider="google",
                request=request,
                user=user,
                log_message="inactive_user",
            )
        security_logger.info("oauth_google_id_token_success user_id=%s", user.pk)
        log_oauth_attempt("google", request, user=user, success=True)
        return Response(get_tokens_for_user(user, message="Login successful with Google"))

    def _post_access_token(self, request, token):
        security_logger.info("oauth_google_access_token_attempt")
        if not (getattr(settings, "SOCIAL_AUTH_GOOGLE_OAUTH2_KEY", None) or "").strip():
            return _oauth_error_response(
                "Google OAuth is not configured.",
                status.HTTP_501_NOT_IMPLEMENTED,
                provider="google",
                request=request,
                log_message="not_configured",
            )
        try:
            strategy = load_strategy(request)
            backend = load_backend(
                strategy=strategy, name="google-oauth2", redirect_uri=None
            )
            user = backend.do_auth(token)
        except MissingBackend:
            logger.error("Google OAuth2 backend not registered")
            return _oauth_error_response(
                "Google login is not configured.",
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                provider="google",
                request=request,
                log_message="missing_backend",
            )
        except AuthTokenError as e:
            logger.warning("Invalid Google access token: %s", e)
            return _oauth_error_response(
                "Invalid Google token.",
                status.HTTP_401_UNAUTHORIZED,
                provider="google",
                request=request,
                log_message="invalid_access_token",
            )
        except AuthException as e:
            logger.warning("Google OAuth error: %s", e)
            return _oauth_error_response(
                "Invalid Google token.",
                status.HTTP_401_UNAUTHORIZED,
                provider="google",
                request=request,
                log_message="auth_exception",
            )
        except Exception as e:
            logger.exception("Google access_token login failed: %s", e)
            return _oauth_error_response(
                f"Google login failed: {e!s}",
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                provider="google",
                request=request,
                log_message="exception",
            )
        if not user:
            return _oauth_error_response(
                "Failed to authenticate with Google.",
                status.HTTP_401_UNAUTHORIZED,
                provider="google",
                request=request,
                log_message="no_user",
            )
        if not user.is_active:
            return _oauth_error_response(
                "User account is disabled.",
                status.HTTP_401_UNAUTHORIZED,
                provider="google",
                request=request,
                user=user,
                log_message="inactive_user",
            )
        security_logger.info("oauth_google_access_token_success user_id=%s", user.pk)
        log_oauth_attempt("google", request, user=user, success=True)
        return Response(get_tokens_for_user(user, message="Login successful with Google"))


class FacebookOAuthView(APIView):
    """POST /facebook — access_token via social-auth pipeline + JWT."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        ip_key = oauth_client_ip(request) or "unknown"
        if not check_oauth_rate_limit(f"facebook:{ip_key}"):
            return _oauth_rate_limit_response("facebook", request)

        access_token = request.data.get("access_token")
        if not access_token:
            return _oauth_error_response(
                "access_token is required.",
                status.HTTP_400_BAD_REQUEST,
                provider="facebook",
                request=request,
                log_message="missing_token",
            )
        security_logger.info("oauth_facebook_access_token_attempt")
        if not (getattr(settings, "SOCIAL_AUTH_FACEBOOK_KEY", None) or "").strip():
            return _oauth_error_response(
                "Facebook OAuth is not configured.",
                status.HTTP_501_NOT_IMPLEMENTED,
                provider="facebook",
                request=request,
                log_message="not_configured",
            )
        try:
            strategy = load_strategy(request)
            backend = load_backend(
                strategy=strategy, name="facebook", redirect_uri=None
            )
            user = backend.do_auth(access_token)
        except MissingBackend:
            logger.error("Facebook OAuth backend not registered")
            return _oauth_error_response(
                "Facebook login is not configured.",
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                provider="facebook",
                request=request,
                log_message="missing_backend",
            )
        except AuthTokenError as e:
            logger.warning("Invalid Facebook access token: %s", e)
            return _oauth_error_response(
                "Invalid Facebook token.",
                status.HTTP_401_UNAUTHORIZED,
                provider="facebook",
                request=request,
                log_message="invalid_token",
            )
        except AuthException as e:
            logger.warning("Facebook OAuth error: %s", e)
            return _oauth_error_response(
                "Invalid Facebook token.",
                status.HTTP_401_UNAUTHORIZED,
                provider="facebook",
                request=request,
                log_message="auth_exception",
            )
        except Exception as e:
            logger.exception("Facebook access_token login failed: %s", e)
            return _oauth_error_response(
                f"Facebook login failed: {e!s}",
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                provider="facebook",
                request=request,
                log_message="exception",
            )
        if not user:
            return _oauth_error_response(
                "Failed to authenticate with Facebook.",
                status.HTTP_401_UNAUTHORIZED,
                provider="facebook",
                request=request,
                log_message="no_user",
            )
        if not user.is_active:
            return _oauth_error_response(
                "User account is disabled.",
                status.HTTP_401_UNAUTHORIZED,
                provider="facebook",
                request=request,
                user=user,
                log_message="inactive_user",
            )
        security_logger.info("oauth_facebook_access_token_success user_id=%s", user.pk)
        log_oauth_attempt("facebook", request, user=user, success=True)
        return Response(get_tokens_for_user(user, message="Login successful with Facebook"))
