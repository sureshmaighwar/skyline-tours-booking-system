"""
Celery tasks for admin dashboard monitoring.
"""
from datetime import timedelta

from celery import shared_task
from django.utils import timezone


@shared_task
def check_recurring_errors():
    from apps.admin.services import create_alert_for_recurring_errors

    create_alert_for_recurring_errors()
    return "ok"


@shared_task
def cleanup_old_health_logs():
    from apps.admin.models import SystemHealthLog

    cutoff = timezone.now() - timedelta(days=7)
    deleted, _ = SystemHealthLog.objects.filter(created_at__lt=cutoff).delete()
    return f"deleted_{deleted}"


@shared_task
def auto_expire_alerts():
    from apps.admin.models import SystemAlert

    now = timezone.now()
    n = SystemAlert.objects.filter(auto_expires_at__lt=now, resolved=False).update(
        resolved=True, resolved_at=now
    )
    return f"resolved_{n}"


@shared_task
def run_health_check():
    """Periodic snapshot into SystemHealthLog (same as `python manage.py health_check`)."""
    from django.core.management import call_command
    from io import StringIO

    out = StringIO()
    call_command("health_check", stdout=out)
    return out.getvalue()[:2000]
