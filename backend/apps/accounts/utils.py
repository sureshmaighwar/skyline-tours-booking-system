"""
Accounts app - token generation and verification helpers.
"""
import secrets
from django.contrib.auth import get_user_model
from .models import EmailVerificationToken, PasswordResetToken

User = get_user_model()


def make_token():
    return secrets.token_urlsafe(48)


def create_email_verification_token(user):
    EmailVerificationToken.objects.filter(user=user).delete()
    token = make_token()
    EmailVerificationToken.objects.create(user=user, token=token)
    return token


def verify_email_token(token):
    try:
        ev = EmailVerificationToken.objects.get(token=token)
        ev.user.is_verified = True
        ev.user.save(update_fields=["is_verified", "updated_at"])
        ev.delete()
        return ev.user
    except EmailVerificationToken.DoesNotExist:
        return None


def create_password_reset_token(user):
    token = make_token()
    PasswordResetToken.objects.create(user=user, token=token)
    return token


"""
Accounts app - token generation and verification helpers.
"""
import secrets
from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from .models import EmailVerificationToken, PasswordResetToken

User = get_user_model()

PASSWORD_RESET_TOKEN_EXPIRY = timedelta(hours=24)


def consume_password_reset_token(token):
    try:
        expiry_cutoff = timezone.now() - PASSWORD_RESET_TOKEN_EXPIRY
        pr = PasswordResetToken.objects.get(
            token=token, used=False, created_at__gte=expiry_cutoff
        )
        pr.used = True
        pr.save(update_fields=["used"])
        return pr.user
    except PasswordResetToken.DoesNotExist:
        return None
