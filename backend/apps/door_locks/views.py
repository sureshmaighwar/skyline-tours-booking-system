"""
Door locks API - list locks (admin), unlock/lock, status, card, access-logs, generate-code.
Rate limit on unlock (10/min). Permissions: admin or owner of current booking.
"""
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ReadOnlyModelViewSet
from rest_framework.pagination import PageNumberPagination
from django.utils import timezone
from django.core.cache import cache

from .models import DoorLock, AccessLog, AccessMethod
from .serializers import DoorLockSerializer, CardRegistrationSerializer, AccessLogSerializer, GenerateCodeSerializer
from .lock_service import (
    get_lock_by_room_id,
    lock_command,
    get_status,
    register_card,
    delete_card,
    generate_temp_code,
)
from .permissions import IsLockAdmin, user_can_access_lock
from apps.core.throttling import LockControlThrottle

UNLOCK_RATE_LIMIT = 10
UNLOCK_RATE_WINDOW = 60  # seconds


def _get_lock_or_404(room_id):
    lock = get_lock_by_room_id(room_id)
    if not lock:
        return None, Response(
            {"success": False, "message": "Room or door lock not found.", "data": None},
            status=status.HTTP_404_NOT_FOUND,
        )
    return lock, None


def _log_access(lock, request, access_method: str, success: bool, error_message: str = ""):
    ip = request.META.get("REMOTE_ADDR") or None
    AccessLog.objects.create(
        lock=lock,
        user=request.user if request.user.is_authenticated else None,
        access_method=access_method,
        success=success,
        error_message=(error_message or "")[:500],
        ip_address=ip,
    )
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        layer = get_channel_layer()
        if layer:
            room_id = str(lock.room.uuid) if lock.room_id else str(lock.uuid)
            lock_id = str(lock.uuid)
            event_name = "access_granted" if success else "access_denied"
            payload = {
                "type": "lock_event",
                "event": event_name,
                "success": success,
                "room_id": room_id,
                "lock_id": lock_id,
                "message": error_message or "",
            }
            # Room-specific group
            async_to_sync(layer.group_send)(f"lock_{room_id}", payload)
            # Admin group
            async_to_sync(layer.group_send)("admin", payload)
            # User who made the request
            if getattr(request, "user", None) and request.user.is_authenticated:
                async_to_sync(layer.group_send)(f"user_{request.user.pk}", payload)
    except Exception:
        pass


def _broadcast_lock_status(lock, is_locked=None, battery_level=None):
    """Send lock_status_changed to channel groups."""
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        layer = get_channel_layer()
        if not layer:
            return
        room_id = str(lock.room.uuid) if lock.room_id else str(lock.uuid)
        payload = {
            "type": "lock_status_changed",
            "room_id": room_id,
            "lock_id": str(lock.uuid),
            "is_locked": is_locked if is_locked is not None else getattr(lock, "is_locked", True),
            "battery_level": battery_level if battery_level is not None else getattr(lock, "battery_level", None),
        }
        for group in [f"lock_{room_id}", "admin"]:
            async_to_sync(layer.group_send)(group, payload)
    except Exception:
        pass


def _check_unlock_rate_limit(user) -> tuple[bool, str]:
    key = f"unlock_count:{user.pk}:{timezone.now().strftime('%Y%m%d%H%M')}"
    count = cache.get(key, 0)
    if count >= UNLOCK_RATE_LIMIT:
        return False, "Too many unlock attempts. Try again later."
    cache.set(key, count + 1, timeout=UNLOCK_RATE_WINDOW)
    return True, ""


def _api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


class LockPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class DoorLockViewSet(ReadOnlyModelViewSet):
    """List all locks (admin only), retrieve by uuid."""
    permission_classes = [IsAuthenticated, IsLockAdmin]
    serializer_class = DoorLockSerializer
    pagination_class = LockPagination
    lookup_field = "uuid"
    lookup_url_kwarg = "uuid"
    queryset = DoorLock.objects.select_related("room").all()


class LockUnlockView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [LockControlThrottle]

    def post(self, request, room_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        ok, msg = _check_unlock_rate_limit(request.user)
        if not ok:
            return _api_response(success=False, data=None, message=msg, status_code=status.HTTP_429_TOO_MANY_REQUESTS)
        success, msg = lock_command(lock, "unlock")
        _log_access(lock, request, AccessMethod.REMOTE, success, msg)
        if success:
            lock.last_accessed = timezone.now()
            lock.is_locked = False
            lock.save(update_fields=["last_accessed", "is_locked", "updated_at"])
            _broadcast_lock_status(lock, is_locked=False)
            return _api_response(success=True, data={"status": "unlocked"}, message="Unlocked.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Unlock failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


class LockLockView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [LockControlThrottle]

    def post(self, request, room_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        success, msg = lock_command(lock, "lock")
        _log_access(lock, request, AccessMethod.REMOTE, success, msg)
        if success:
            lock.last_accessed = timezone.now()
            lock.is_locked = True
            lock.save(update_fields=["last_accessed", "is_locked", "updated_at"])
            _broadcast_lock_status(lock, is_locked=True)
            return _api_response(success=True, data={"status": "locked"}, message="Locked.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Lock failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


class LockStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, room_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
        if not user_can_access_lock(request.user, lock):
            return _api_response(success=False, data=None, message="Permission denied.", status_code=status.HTTP_403_FORBIDDEN)
        data = get_status(lock, use_cache=True)
        return _api_response(success=True, data=data, status_code=200)


class LockCardRegisterView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, room_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
        if not IsLockAdmin().has_permission(request, self):
            return _api_response(success=False, data=None, message="Admin only.", status_code=status.HTTP_403_FORBIDDEN)
        ser = CardRegistrationSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        card_id = ser.validated_data["card_id"]
        success, msg = register_card(lock, card_id)
        if success:
            lock.card_id = card_id
            lock.save(update_fields=["card_id_encrypted", "updated_at"])
            return _api_response(success=True, data={"status": "registered", "card_id": card_id}, message="Card registered.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Register failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


class LockCardDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, room_id, card_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
        if not IsLockAdmin().has_permission(request, self):
            return _api_response(success=False, data=None, message="Admin only.", status_code=status.HTTP_403_FORBIDDEN)
        success, msg = delete_card(lock, card_id)
        if success:
            if lock.card_id == card_id:
                lock.card_id = ""
                lock.save(update_fields=["card_id_encrypted", "updated_at"])
            return _api_response(success=True, data=None, message="Card deactivated.", status_code=200)
        return _api_response(success=False, data=None, message=msg or "Delete failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


class LockAccessLogsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, room_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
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
        return _api_response(success=True, data=data, status_code=200)


class LockGenerateCodeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, room_id):
        lock, err = _get_lock_or_404(room_id)
        if err:
            return err
        if not IsLockAdmin().has_permission(request, self):
            return _api_response(success=False, data=None, message="Admin only.", status_code=status.HTTP_403_FORBIDDEN)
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
