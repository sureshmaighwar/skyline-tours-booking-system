"""
POST /api/integrations/cardlock/events/ — ingest from website_sync (CardLock MDB agent).
Auth: X-Cardlock-Ingest-Key (recommended) or Authorization: Bearer <CARDLOCK_INGEST_SECRET>.
"""
import logging

from django.conf import settings
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .cardlock_room_sync import sync_door_lock_from_cardlock_event
from .models import CardLockInboundEvent
from .serializers import CardLockIngestSerializer

logger = logging.getLogger(__name__)


def _ingest_bearer_or_header(request) -> str:
    """
    Prefer X-Cardlock-Ingest-Key so CardLock ingest never competes with JWT Bearer on /api/.
    Also read HTTP_* META keys (some proxies only set META).
    """
    key = (
        request.headers.get("X-Cardlock-Ingest-Key")
        or request.META.get("HTTP_X_CARDLOCK_INGEST_KEY")
        or ""
    ).strip()
    if key:
        return key

    auth = (
        request.headers.get("Authorization")
        or request.META.get("HTTP_AUTHORIZATION")
        or ""
    ).strip()
    parts = auth.split(None, 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return ""


def _client_ip(request) -> str:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()[:45]
    return (request.META.get("REMOTE_ADDR") or "")[:45]


class CardLockIngestView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        secret = (getattr(settings, "CARDLOCK_INGEST_SECRET", "") or "").strip()
        if not secret:
            return Response(
                {
                    "success": False,
                    "message": "CardLock ingest is not configured (set CARDLOCK_INGEST_SECRET).",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        token = _ingest_bearer_or_header(request)
        if not token or token != secret:
            return Response(
                {"success": False, "message": "Invalid or missing ingest credentials."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        ser = CardLockIngestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        raw_time = (d.get("event_time") or "").strip()
        event_time = None
        if raw_time:
            norm = raw_time[:-1] + "+00:00" if raw_time.endswith("Z") else raw_time
            event_time = parse_datetime(norm)

        payload = d.get("data")
        data_dict = payload if isinstance(payload, dict) else {}

        ev = CardLockInboundEvent.objects.create(
            hotel_id=d["hotel_id"],
            device_id=d["device_id"],
            source=d.get("source") or "",
            source_table=d["source_table"],
            source_key=d["source_key"],
            event_type=d["event_type"],
            event_time=event_time,
            data=data_dict,
            remote_ip=_client_ip(request),
        )
        try:
            sync_door_lock_from_cardlock_event(ev)
        except Exception:
            logger.exception("CardLock → DoorLock sync failed (inbound id=%s)", ev.pk)
        return Response({"success": True, "data": {"id": ev.pk}}, status=status.HTTP_201_CREATED)
