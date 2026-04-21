"""
Celery tasks for accounts app - verification and password reset emails.
Password reset uses apps.emails HTML template.
"""
from celery import shared_task
from django.conf import settings
from django.contrib.auth import get_user_model

User = get_user_model()


@shared_task
def send_verification_email(user_id: int, token: str):
    """
    Send email verification link to user.
    Called after registration; link should point to app (expo deep link or web).
    """
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return
    verify_url = getattr(
        settings,
        "EMAIL_VERIFY_URL",
        None,
    ) or f"{getattr(settings, 'FRONTEND_URL', 'http://localhost:8081')}/verify-email"
    verify_url = f"{verify_url.rstrip('/')}?token={token}"
    from apps.emails.services import send_verification_link_email

    send_verification_link_email(user, verify_url)


@shared_task
def send_password_reset_email(user_id: int, token: str):
    """Send password reset link using apps.emails HTML template."""
    from django.conf import settings
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return
    reset_url = getattr(
        settings,
        "PASSWORD_RESET_URL",
        None,
    ) or f"{getattr(settings, 'FRONTEND_URL', 'http://localhost:8081')}/reset-password"
    reset_url = f"{reset_url.rstrip('/')}?token={token}"
    from apps.emails.tasks import send_password_reset
    return send_password_reset(user_id, reset_url)
