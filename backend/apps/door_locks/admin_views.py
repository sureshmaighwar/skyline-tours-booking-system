"""
Admin-only door lock API under /api/admin/door-locks/.
Super_admin / manager / Django superuser. Unlock rate limit: 10/min per user.
"""
import logging

from django.db import connection
from django.db.utils import DatabaseError, ProgrammingError
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.filters import SearchFilter
from rest_framework.pagination import PageNumberPagination

from apps.admin.permissions import IsAdminDashboardUser
from .models import AccessLog, CardLockInboundEvent, DoorLock, LockStatus
from .permissions import IsAdminDoorLockManager
from .cardlock_display import build_cardinfo_lookup_from_events
from .serializers import (
    AdminDoorLockListSerializer,
    AdminDoorLockDetailSerializer,
    AdminAccessLogSerializer,
    AdminUnlockSerializer,
    GenerateCodeSerializer,
    CardLockInboundEventSerializer,
)
from .lock_service import lock_command, generate_temp_code
from .views import _log_access, _broadcast_lock_status, _api_response

logger = logging.getLogger(__name__)

ADMIN_UNLOCK_LIMIT = 10
ADMIN_UNLOCK_WINDOW = 60


def _public_table_exists(table_name: str) -> bool:
    """Door-lock tables are optional (not in new_schema.sql); avoid 500s when absent."""
    try:
        return table_name in connection.introspection.table_names()
    except Exception:
        return False


def _empty_door_lock_stats_payload():
    return {
        "total_locks": 0,
        "online": 0,
        "offline": 0,
        "low_battery": 0,
        "access_today": 0,
        "failed_attempts_today": 0,
        "sync_events_today": 0,
    }


def _admin_unlock_rate_ok(user) -> tuple[bool, str]:
    """
    Rolling window: first request starts a 60s TTL bucket; incr until limit.
    (Calendar-minute keys broke when each unlock took many seconds — bucket kept resetting.)
    """
    from django.core.cache import cache

    key = f"admin_door_unlock:{user.pk}"
    count = cache.get(key)
    if count is None:
        cache.set(key, 1, timeout=ADMIN_UNLOCK_WINDOW)
        return True, ""
    if count >= ADMIN_UNLOCK_LIMIT:
        return False, "Too many unlock attempts. Try again in a minute."
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 1, timeout=ADMIN_UNLOCK_WINDOW)
    return True, ""


class AdminDoorLockPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class AdminDoorLockViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/admin/door-locks/
    GET /api/admin/door-locks/{id}/
    GET /api/admin/door-locks/{id}/access-logs/
    POST /api/admin/door-locks/{id}/unlock/
    POST /api/admin/door-locks/{id}/lock/
    POST /api/admin/door-locks/{id}/generate-code/
    GET /api/admin/door-locks/stats/
    """

    permission_classes = [IsAuthenticated, IsAdminDashboardUser, IsAdminDoorLockManager]
    pagination_class = AdminDoorLockPagination
    lookup_field = "pk"
    lookup_value_regex = r"[0-9]+"  # avoid conflict with /stats/ and other list actions
    filter_backends = [SearchFilter]
    search_fields = ["room__room_number", "lock_serial_number"]

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["cardinfo_lookup"] = {}
        if getattr(self, "action", None) in ("list", "retrieve") and _public_table_exists(
            "door_locks_cardlockinboundevent"
        ):
            try:
                ctx["cardinfo_lookup"] = build_cardinfo_lookup_from_events()
            except Exception:
                logger.exception("build_cardinfo_lookup_from_events failed")
        return ctx

    def get_queryset(self):
        if not _public_table_exists("door_lock"):
            return DoorLock.objects.none()
        qs = DoorLock.objects.select_related("room", "room__room_type").all().order_by("lock_serial_number")
        conn = (self.request.query_params.get("connection_status") or "").strip().lower()
        if conn == "online":
            qs = qs.filter(status__iexact="active")
        elif conn == "offline":
            qs = qs.filter(status__iexact="inactive")
        elif conn == "error":
            qs = qs.filter(status__iexact="error")
        elif conn == "low_battery":
            qs = qs.filter(battery_level__isnull=False, battery_level__lte=20)
        return qs

    def get_serializer_class(self):
        if self.action == "retrieve":
            return AdminDoorLockDetailSerializer
        return AdminDoorLockListSerializer

    def list(self, request, *args, **kwargs):
        try:
            queryset = self.filter_queryset(self.get_queryset())
            page = self.paginate_queryset(queryset)
            ser = self.get_serializer(page if page is not None else queryset, many=True)
            if page is not None:
                return _api_response(success=True, data=self.get_paginated_response(ser.data).data)
            return _api_response(
                success=True,
                data={"count": queryset.count(), "next": None, "previous": None, "results": ser.data},
            )
        except (DatabaseError, ProgrammingError) as e:
            logger.warning("admin door-locks list: %s", e)
            return _api_response(
                success=True,
                data={"count": 0, "next": None, "previous": None, "results": []},
            )

    def retrieve(self, request, *args, **kwargs):
        try:
            instance = self.get_object()
            ser = self.get_serializer(instance)
            return _api_response(success=True, data=ser.data)
        except (DatabaseError, ProgrammingError) as e:
            logger.warning("admin door-locks retrieve: %s", e)
            return _api_response(
                success=False,
                data=None,
                message="Door lock data is unavailable (database schema mismatch).",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    @action(detail=False, methods=["get"], url_path="stats")
    def stats(self, request):
        today = timezone.now().date()
        if not _public_table_exists("door_lock"):
            return _api_response(success=True, data=_empty_door_lock_stats_payload())
        try:
            total = DoorLock.objects.count()
            online = DoorLock.objects.filter(status=LockStatus.ACTIVE).count()
            offline = DoorLock.objects.filter(status=LockStatus.INACTIVE).count()
            low_battery = DoorLock.objects.filter(
                battery_level__isnull=False, battery_level__lte=20
            ).count()
            access_today = 0
            failed_today = 0
            if _public_table_exists("access_log"):
                access_today = AccessLog.objects.filter(access_time__date=today).count()
                failed_today = AccessLog.objects.filter(
                    access_time__date=today, success=False
                ).count()
            sync_today = 0
            if _public_table_exists("door_locks_cardlockinboundevent"):
                sync_today = CardLockInboundEvent.objects.filter(
                    created_at__date=today
                ).count()
            payload = {
                "total_locks": total,
                "online": online,
                "offline": offline,
                "low_battery": low_battery,
                "access_today": access_today,
                "failed_attempts_today": failed_today,
                "sync_events_today": sync_today,
            }
            return _api_response(success=True, data=payload)
        except (DatabaseError, ProgrammingError) as e:
            logger.warning("admin door-locks stats: %s", e)
            return _api_response(success=True, data=_empty_door_lock_stats_payload())

    @action(detail=True, methods=["get"], url_path="access-logs")
    def access_logs(self, request, pk=None):
        lock = self.get_object()
        logs = AccessLog.objects.filter(lock=lock).select_related("user").order_by("-access_time")
        paginator = AdminDoorLockPagination()
        page = paginator.paginate_queryset(logs, request, view=self)
        ser = AdminAccessLogSerializer(page if page is not None else logs, many=True)
        if page is not None:
            return _api_response(success=True, data=paginator.get_paginated_response(ser.data).data)
        return _api_response(
            success=True,
            data={"count": logs.count(), "next": None, "previous": None, "results": ser.data},
        )

    @action(detail=True, methods=["post"], url_path="unlock")
    def unlock(self, request, pk=None):
        lock = self.get_object()
        ok, msg = _admin_unlock_rate_ok(request.user)
        if not ok:
            return _api_response(success=False, data=None, message=msg, status_code=status.HTTP_429_TOO_MANY_REQUESTS)

        body = AdminUnlockSerializer(data=request.data or {})
        body.is_valid(raise_exception=True)
        reason = (body.validated_data.get("reason") or "").strip()
        if reason:
            logger.info("admin_unlock lock_id=%s user=%s reason=%s", lock.pk, request.user.pk, reason[:200])

        success, cmd_msg = lock_command(lock, "unlock")
        _log_access(lock, request, "remote", success, cmd_msg)
        if success:
            lock.last_accessed = timezone.now()
            lock.save(update_fields=["last_accessed"])
            _broadcast_lock_status(lock, is_locked=False)
            return _api_response(success=True, data={"status": "unlocked"}, message="Door unlocked.", status_code=200)
        return _api_response(
            success=False,
            data=None,
            message=cmd_msg or "Unlock failed.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    @action(detail=True, methods=["post"], url_path="lock")
    def lock(self, request, pk=None):
        lock = self.get_object()
        success, cmd_msg = lock_command(lock, "lock")
        _log_access(lock, request, "remote", success, cmd_msg)
        if success:
            lock.last_accessed = timezone.now()
            lock.save(update_fields=["last_accessed"])
            _broadcast_lock_status(lock, is_locked=True)
            return _api_response(success=True, data={"status": "locked"}, message="Door locked.", status_code=200)
        return _api_response(
            success=False,
            data=None,
            message=cmd_msg or "Lock failed.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    @action(detail=True, methods=["post"], url_path="generate-code")
    def generate_code(self, request, pk=None):
        lock = self.get_object()
        ser = GenerateCodeSerializer(data=request.data or {})
        ser.is_valid(raise_exception=True)
        duration = ser.validated_data.get("duration_minutes", 60)
        code, msg = generate_temp_code(lock, duration_minutes=duration)
        if code:
            _log_access(lock, request, "code", True, "Temporary code generated.")
            return _api_response(
                success=True,
                data={"code": code, "duration_minutes": duration},
                message="Temporary code generated.",
                status_code=200,
            )
        return _api_response(success=False, data=None, message=msg or "Generate failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


class AdminCardLockSyncEventViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/admin/cardlock-sync-events/
    Recent rows from the CardLock MDB agent (website_sync).
    """

    permission_classes = [IsAuthenticated, IsAdminDashboardUser, IsAdminDoorLockManager]
    serializer_class = CardLockInboundEventSerializer
    pagination_class = AdminDoorLockPagination
    http_method_names = ["get", "head", "options"]

    def get_queryset(self):
        if not _public_table_exists("door_locks_cardlockinboundevent"):
            return CardLockInboundEvent.objects.none()
        qs = CardLockInboundEvent.objects.all().order_by("-created_at")
        st = (self.request.query_params.get("source_table") or "").strip()
        if st:
            qs = qs.filter(source_table=st)
        return qs

    def list(self, request, *args, **kwargs):
        try:
            queryset = self.filter_queryset(self.get_queryset())
            page = self.paginate_queryset(queryset)
            ser = self.get_serializer(page if page is not None else queryset, many=True)
            if page is not None:
                return _api_response(success=True, data=self.get_paginated_response(ser.data).data)
            return _api_response(
                success=True,
                data={"count": queryset.count(), "next": None, "previous": None, "results": ser.data},
            )
        except (DatabaseError, ProgrammingError) as e:
            logger.warning("admin cardlock-sync-events list: %s", e)
            return _api_response(
                success=True,
                data={"count": 0, "next": None, "previous": None, "results": []},
            )

    def retrieve(self, request, *args, **kwargs):
        try:
            instance = self.get_object()
            ser = self.get_serializer(instance)
            return _api_response(success=True, data=ser.data)
        except (DatabaseError, ProgrammingError) as e:
            logger.warning("admin cardlock-sync-events retrieve: %s", e)
            return _api_response(
                success=False,
                data=None,
                message="CardLock sync data is unavailable (database schema mismatch).",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
