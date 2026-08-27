"""
Celery tasks for bookings: release holds; email tasks delegated to apps.emails.
"""
import logging
import os

from celery import shared_task
from django.utils import timezone

logger = logging.getLogger(__name__)


@shared_task
def release_expired_holds():
    """
    Auto-release booking holds that have passed expires_at.
    Run every minute via Celery Beat (or call from release_hold_after_minutes).
    """
    from apps.bookings.models import BookingHold
    expired = BookingHold.objects.filter(is_active=True, expires_at__lte=timezone.now())
    count = expired.update(is_active=False)
    return count


@shared_task
def release_hold_after_minutes(hold_id, minutes=10):
    """
    Deactivate a specific hold after `minutes` (default 10).
    Optionally use Redis TTL elsewhere; this task is the DB cleanup.
    """
    from apps.bookings.models import BookingHold
    try:
        hold = BookingHold.objects.get(id=hold_id, is_active=True)
    except BookingHold.DoesNotExist:
        return
    if timezone.now() >= hold.expires_at:
        hold.is_active = False
        hold.save(update_fields=["is_active"])


@shared_task
def schedule_hold_expiry(hold_id):
    """Schedule task to release hold after 10 minutes."""
    return release_hold_after_minutes.apply_async(args=[hold_id], countdown=60 * 10)


@shared_task
def send_booking_confirmation_email(booking_id):
    """Delegate to apps.emails.tasks (kept for backwards compatibility)."""
    from apps.emails.tasks import send_booking_confirmation
    return send_booking_confirmation(booking_id)


@shared_task
def send_payment_receipt_email(booking_id):
    """Delegate to apps.emails.tasks (kept for backwards compatibility)."""
    from apps.emails.tasks import send_payment_receipt
    return send_payment_receipt(booking_id, None)


@shared_task
def send_booking_reminder_emails():
    """Delegate to apps.emails.tasks (kept for backwards compatibility)."""
    from apps.emails.tasks import send_booking_reminder
    return send_booking_reminder()


@shared_task(bind=True, max_retries=3)
def ingest_booking_com_from_file(self):
    """
    Poll ``BOOKING_COM_STATE_JSON_PATH`` (same file the scraper updates) and ingest.

    Scheduled by Celery Beat when ``BOOKING_COM_STATE_JSON_PATH`` is set (see ``config.settings``).
    Retries on failure (e.g. file temporarily locked) with a 5-minute backoff.
    """
    from django.conf import settings

    path = getattr(settings, "BOOKING_COM_STATE_JSON_PATH", "") or ""
    path = path.strip()
    if not path:
        return {"skipped": True, "reason": "BOOKING_COM_STATE_JSON_PATH not set"}

    if not os.path.isfile(path):
        logger.warning("Booking.com state JSON not found yet: %s", path)
        return {"skipped": True, "reason": "file not found", "path": path}

    from apps.bookings.ota_booking_com import ingest_bookings_state_file

    try:
        result = ingest_bookings_state_file(path)
        logger.info(
            "ingest_booking_com_from_file ok: created=%s updated=%s errors=%s",
            result.get("created"),
            result.get("updated"),
            result.get("errors"),
        )
        return result
    except Exception as exc:
        logger.exception("ingest_booking_com_from_file failed for %s", path)
        raise self.retry(exc=exc, countdown=300) from exc
