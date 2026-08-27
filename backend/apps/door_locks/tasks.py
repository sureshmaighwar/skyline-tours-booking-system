"""
Celery tasks for door locks.

- **HTTP ingest:** ``website_sync`` POSTs to ``/api/integrations/cardlock/events/`` (unchanged).
- **MDB poll:** If ``CARDLOCK_DATABASE_PATH`` is set, ``sync_door_lock_data`` also reads ``RoomInfo``
  via pyodbc (same ODBC approach as ``website_sync``).
"""
import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.db import DatabaseError
from django.utils import timezone

logger = logging.getLogger(__name__)


def _heartbeat_payload() -> dict:
    from .models import CardLockInboundEvent, DoorLock

    now = timezone.now()
    try:
        door_count = DoorLock.objects.count()
        event_count = CardLockInboundEvent.objects.count()
    except DatabaseError as exc:
        logger.warning(
            "Door lock tables missing or DB error (run: python manage.py migrate door_locks): %s",
            exc,
        )
        return {
            "door_lock_rows": None,
            "cardlock_inbound_events": None,
            "heartbeat_error": "door_lock tables not ready — run migrate (see door_locks 0002)",
        }
    try:
        latest = (
            CardLockInboundEvent.objects.order_by("-created_at")
            .values_list("created_at", flat=True)
            .first()
        )
    except DatabaseError:
        latest = None

    secret_ok = bool((getattr(settings, "CARDLOCK_INGEST_SECRET", "") or "").strip())
    if not secret_ok:
        logger.warning(
            "sync_door_lock_data: CARDLOCK_INGEST_SECRET is empty; HTTP CardLock ingest will reject payloads."
        )

    hours = 24
    since = now - timedelta(hours=hours)
    try:
        recent_events = CardLockInboundEvent.objects.filter(created_at__gte=since).count()
    except DatabaseError:
        recent_events = None

    return {
        "door_lock_rows": door_count,
        "cardlock_inbound_events": event_count,
        "events_last_%sh" % hours: recent_events,
        "latest_inbound_event_at": latest.isoformat() if latest else None,
        "cardlock_ingest_configured": secret_ok,
    }


def run_door_lock_sync_cycle() -> dict:
    """
    One cycle: optional MDB RoomInfo poll + HTTP-ingest heartbeat stats.
    Used by Celery and by synchronous admin API / management commands.
    """
    out: dict = {"heartbeat": _heartbeat_payload()}
    if out["heartbeat"].get("heartbeat_error"):
        out["mdb"] = {"skipped": True, "reason": out["heartbeat"]["heartbeat_error"]}
        logger.info("run_door_lock_sync_cycle: skipped MDB until DB tables exist")
        return out
    path = (getattr(settings, "CARDLOCK_DATABASE_PATH", "") or "").strip()
    if path:
        from .cardlock_mdb_poll import sync_roominfo_from_access_db

        out["mdb"] = sync_roominfo_from_access_db(path)
    else:
        out["mdb"] = {"skipped": True, "reason": "CARDLOCK_DATABASE_PATH not set"}
    logger.info("run_door_lock_sync_cycle finished")
    return out


@shared_task(bind=True, max_retries=3)
def sync_door_lock_data(self):
    """
    Scheduled by Celery Beat when ``CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS`` > 0.

    Polls ``RoomInfo`` when ``CARDLOCK_DATABASE_PATH`` is set; always attaches ingest heartbeat.
    """
    try:
        return run_door_lock_sync_cycle()
    except Exception as exc:
        logger.exception("sync_door_lock_data failed")
        raise self.retry(exc=exc, countdown=120) from exc
