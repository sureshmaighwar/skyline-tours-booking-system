"""
Accounts app API views - registration, login, logout, OAuth, verification, password reset.
"""
import logging
import threading
from django.conf import settings
from django.contrib.auth import get_user_model, authenticate
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import AuthProvider
from .serializers import (
    UserSerializer,
    UserCreateSerializer,
    LoginSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer,
    EmailVerificationSerializer,
    ChangePasswordSerializer,
)
from .utils import (
    create_email_verification_token,
    verify_email_token,
    create_password_reset_token,
    consume_password_reset_token,
)
from .throttling import (
    AuthAnonThrottle,
    AuthUserThrottle,
    PasswordResetThrottle,
    record_failed_login,
    clear_failed_logins,
    is_locked_out,
)
from . import tasks as account_tasks

User = get_user_model()
logger = logging.getLogger(__name__)


def get_tokens_for_user(user):
    """Return access + refresh JWT for user."""
    refresh = RefreshToken.for_user(user)
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
        "user": UserSerializer(user).data,
    }


class RegisterView(APIView):
    """POST /register - create user, send verification email via Celery."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        ser = UserCreateSerializer(data=request.data)
        if not ser.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": ser.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = ser.save()
        token = create_email_verification_token(user)
        # Queue emails; never let email failures cause 500 — registration always succeeds
        try:
            self._send_verification_email(user.pk, token)
            self._send_welcome_email(user.pk)
        except Exception as e:
            logger.warning("Registration emails could not be sent for user %s: %s", user.pk, e, exc_info=True)
        user_data = UserSerializer(user).data
        payload = {
            "success": True,
            "data": {
                "user": user_data,
                "email": user.email,
            },
            "message": "Registration successful. Please verify your email.",
        }
        if getattr(settings, "DEBUG", False):
            payload["data"] = {**payload["data"], "verification_token": token}
        return Response(payload, status=status.HTTP_201_CREATED)

    def _send_verification_email(self, user_id, token):
        """Queue verification email. If broker is down, run in thread so response is not blocked."""
        try:
            account_tasks.send_verification_email.delay(user_id, token)
        except Exception:
            def _run():
                try:
                    account_tasks.send_verification_email.apply(args=(user_id, token))
                except Exception as e:
                    logger.warning("Verification email failed for user_id=%s: %s", user_id, e)
            threading.Thread(target=_run, daemon=True).start()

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
        ser = LoginSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        email = ser.validated_data["email"].lower()
        if is_locked_out(email):
            return Response(
                {"detail": "Account temporarily locked due to too many failed attempts. Try again later."},
                status=status.HTTP_403_FORBIDDEN,
            )
        user = authenticate(
            request,
            email=email,
            password=ser.validated_data["password"],
        )
        if not user:
            record_failed_login(email)
            return Response(
                {"detail": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not user.is_active:
            return Response(
                {"detail": "User account is disabled."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        clear_failed_logins(email)
        return Response(get_tokens_for_user(user))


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
        return Response(UserSerializer(request.user).data)

    def put(self, request):
        ser = UserSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def patch(self, request):
        ser = UserSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)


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
        request.user.save(update_fields=["password", "updated_at"])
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
            {"message": "Email verified.", "user": UserSerializer(user).data}
        )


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
        account_tasks.send_password_reset_email.delay(user.pk, token)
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
        user.save(update_fields=["password", "updated_at"])
        return Response({"message": "Password has been reset."})


def _get_or_create_oauth_user(email, name=None, provider=AuthProvider.EMAIL):
    """Get or create user by email for OAuth; set auth_provider and name."""
    email = (email or "").lower().strip()
    if not email:
        return None
    try:
        user = User.objects.get(email__iexact=email)
        if user.auth_provider != provider:
            user.auth_provider = provider
            if name:
                parts = name.strip().split(None, 1)
                user.first_name = parts[0] if parts else ""
                user.last_name = parts[1] if len(parts) > 1 else ""
            user.save(update_fields=["auth_provider", "first_name", "last_name", "updated_at"])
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
            auth_provider=provider,
            is_verified=True,
        )
        user.set_unusable_password()
        user.save()
        return user


class GoogleOAuthView(APIView):
    """POST /google - Google OAuth; body: { \"id_token\": \"...\" } or { \"access_token\": \"...\" }."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        id_token = request.data.get("id_token") or request.data.get("access_token")
        if not id_token:
            return Response(
                {"detail": "id_token or access_token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            from google.oauth2 import id_token
            from google.auth.transport import requests as google_requests
            client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", None)
            if not client_id:
                return Response(
                    {"detail": "Google OAuth is not configured."},
                    status=status.HTTP_501_NOT_IMPLEMENTED,
                )
            idinfo = id_token.verify_oauth2_token(
                id_token,
                google_requests.Request(),
                client_id,
            )
            email = idinfo.get("email")
            name = idinfo.get("name")
        except Exception:
            return Response(
                {"detail": "Invalid Google token."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        user = _get_or_create_oauth_user(email, name=name, provider=AuthProvider.GOOGLE)
        if not user:
            return Response(
                {"detail": "Email not provided by Google."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not user.is_active:
            return Response(
                {"detail": "User account is disabled."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return Response(get_tokens_for_user(user))


class FacebookOAuthView(APIView):
    """POST /facebook - Facebook OAuth; body: { \"access_token\": \"...\" }."""
    permission_classes = [AllowAny]
    throttle_classes = [AuthAnonThrottle]

    def post(self, request):
        access_token = request.data.get("access_token")
        if not access_token:
            return Response(
                {"detail": "access_token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            import urllib.request
            import urllib.parse
            import json
            url = "https://graph.facebook.com/me?fields=id,email,name&access_token=" + urllib.parse.quote(
                access_token, safe=""
            )
            req = urllib.request.Request(url)
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode())
            email = data.get("email")
            name = data.get("name")
        except Exception:
            return Response(
                {"detail": "Invalid Facebook token."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        user = _get_or_create_oauth_user(email, name=name, provider=AuthProvider.FACEBOOK)
        if not user:
            return Response(
                {"detail": "Email not provided by Facebook or permission denied."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not user.is_active:
            return Response(
                {"detail": "User account is disabled."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return Response(get_tokens_for_user(user))
