"""
Door locks API — DoorLockViewSet (CRUD read + unlock, lock, status, access_logs), card, generate-code.
"""
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from django.utils import timezone
from django.core.cache import cache

from .models import DoorLock, AccessLog
from .serializers import (
    DoorLockSerializer,
    CardRegistrationSerializer,
    AccessLogSerializer,
    GenerateCodeSerializer,
)
from .lock_service import (
    lock_command,
    get_status,
    register_card,
    delete_card,
    generate_temp_code,
)
from .permissions import IsLockAdmin, user_can_access_lock
from apps.core.throttling import LockControlThrottle

UNLOCK_RATE_LIMIT = 10
UNLOCK_RATE_WINDOW = 60


def _api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


def _check_unlock_rate_limit(user) -> tuple[bool, str]:
    key = f"unlock_count:{user.pk}:{timezone.now().strftime('%Y%m%d%H%M')}"
    count = cache.get(key, 0)
    if count >= UNLOCK_RATE_LIMIT:
        return False, "Too many unlock attempts. Try again later."
    cache.set(key, count + 1, timeout=UNLOCK_RATE_WINDOW)
    return True, ""


def _log_access(lock, request, access_method: str, success: bool, error_message: str = ""):
    AccessLog.objects.create(
        lock=lock,
        user=request.user if request.user.is_authenticated else None,
        access_method=access_method,
        success=success,
        error_message=(error_message or "")[:500],
    )
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync

        layer = get_channel_layer()
        if layer:
            room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
            lock_id = str(lock.pk)
            event_name = "access_granted" if success else "access_denied"
            payload = {
                "type": "lock_event",
                "event": event_name,
                "success": success,
                "room_id": room_id,
                "lock_id": lock_id,
                "message": error_message or "",
            }
            async_to_sync(layer.group_send)(f"lock_{room_id}", payload)
            async_to_sync(layer.group_send)("admin", payload)
            if getattr(request, "user", None) and request.user.is_authenticated:
                async_to_sync(layer.group_send)(f"user_{request.user.pk}", payload)
    except Exception:
        pass


def _broadcast_lock_status(lock, is_locked=None, battery_level=None):
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync

        layer = get_channel_layer()
        if not layer:
            return
        room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
        payload = {
            "type": "lock_status_changed",
            "room_id": room_id,
            "lock_id": str(lock.pk),
            "is_locked": is_locked if is_locked is not None else getattr(lock, "is_locked", True),
            "battery_level": battery_level if battery_level is not None else getattr(lock, "battery_level", None),
        }
        for group in [f"lock_{room_id}", "admin"]:
            async_to_sync(layer.group_send)(group, payload)
    except Exception:
        pass


class LockPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class DoorLockViewSet(ReadOnlyModelViewSet):
    """
    GET /api/locks/ — list (admin).
    GET /api/locks/<pk>/ — retrieve.
    POST .../unlock/, lock/, GET .../status/, GET .../access_logs/
    """

    serializer_class = DoorLockSerializer
    pagination_class = LockPagination
    queryset = DoorLock.objects.select_related("room").all()
    lookup_field = "pk"
    lookup_url_kwarg = "pk"

    def get_permissions(self):
        if self.action == "list":
            return [IsAuthenticated(), IsLockAdmin()]
        if self.action in (
            "retrieve",
            "unlock",
            "lock",
            "get_status",
            "get_access_logs",
            "card_register",
            "remove_card",
            "generate_code",
        ):
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsLockAdmin()]

    def get_throttles(self):
        if self.action in ("unlock", "lock"):
            return [LockControlThrottle()]
        return super().get_throttles()

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return _api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if not IsLockAdmin().has_permission(request, self) and not user_can_access_lock(request.user, instance):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        ser = self.get_serializer(instance)
        return _api_response(success=True, data=ser.data, message="OK", status_code=200)

    @action(detail=True, methods=["post"], url_path="unlock")
    def unlock(self, request, pk=None):
        lock = self.get_object()
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        ok, msg = _check_unlock_rate_limit(request.user)
        if not ok:
            return _api_response(success=False, data=None, message=msg, status_code=status.HTTP_429_TOO_MANY_REQUESTS)
        success, msg = lock_command(lock, "unlock")
        _log_access(lock, request, "remote", success, msg)
        if success:
            lock.last_accessed = timezone.now()
            lock.save(update_fields=["last_accessed"])
            _broadcast_lock_status(lock, is_locked=False)
            return _api_response(success=True, data={"status": "unlocked"}, message="Unlocked.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Unlock failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)

    @action(detail=True, methods=["post"], url_path="lock")
    def lock(self, request, pk=None):
        lock = self.get_object()
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        success, msg = lock_command(lock, "lock")
        _log_access(lock, request, "remote", success, msg)
        if success:
            lock.last_accessed = timezone.now()
            lock.save(update_fields=["last_accessed"])
            _broadcast_lock_status(lock, is_locked=True)
            return _api_response(success=True, data={"status": "locked"}, message="Locked.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Lock failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)

    @action(detail=True, methods=["get"], url_path="status")
    def get_status(self, request, pk=None):
        lock = self.get_object()
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        data = get_status(lock, use_cache=True)
        return _api_response(success=True, data=data, message="OK", status_code=200)

    @action(detail=True, methods=["get"], url_path="access_logs")
    def get_access_logs(self, request, pk=None):
        lock = self.get_object()
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        logs = AccessLog.objects.filter(lock=lock).select_related("user").order_by("-access_time")
        page = LockPagination()
        page_qs = page.paginate_queryset(logs, request, view=self)
        ser = AccessLogSerializer(page_qs or logs, many=True)
        if page_qs is not None:
            data = page.get_paginated_response(ser.data).data
        else:
            data = ser.data
        return _api_response(success=True, data=data, message="OK", status_code=200)

    @action(detail=True, methods=["post"], url_path="card")
    def card_register(self, request, pk=None):
        lock = self.get_object()
        if not IsLockAdmin().has_permission(request, self):
            return _api_response(success=False, data=None, message="Admin only.", status_code=status.HTTP_403_FORBIDDEN)
        ser = CardRegistrationSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        card_id = ser.validated_data["card_id"]
        success, msg = register_card(lock, card_id)
        if success:
            lock.card_id = card_id
            lock.save(update_fields=["card_id"])
            return _api_response(success=True, data={"status": "registered", "card_id": card_id}, message="Card registered.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Register failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)

    @action(detail=True, methods=["post"], url_path="card/remove")
    def remove_card(self, request, pk=None):
        lock = self.get_object()
        if not IsLockAdmin().has_permission(request, self):
            return _api_response(success=False, data=None, message="Admin only.", status_code=status.HTTP_403_FORBIDDEN)
        card_id = (request.data.get("card_id") or "").strip()
        if not card_id:
            return _api_response(success=False, data=None, message="card_id is required.", status_code=status.HTTP_400_BAD_REQUEST)
        success, msg = delete_card(lock, card_id)
        if success:
            if lock.card_id == card_id:
                lock.card_id = ""
                lock.save(update_fields=["card_id"])
            return _api_response(success=True, data=None, message="Card deactivated.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Delete failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)

    @action(detail=True, methods=["post"], url_path="generate-code")
    def generate_code(self, request, pk=None):
        lock = self.get_object()
        ser = GenerateCodeSerializer(data=request.data or {})
        ser.is_valid(raise_exception=True)
        duration = ser.validated_data.get("duration_minutes", 60)
        code, msg = generate_temp_code(lock, duration_minutes=duration)
        if code:
            return _api_response(
                success=True,
                data={"code": code, "duration_minutes": duration},
                message="Temporary code generated.",
                status_code=200,
            )
        return _api_response(success=False, data=None, message=msg or "Generate failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)