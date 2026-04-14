"""
Admin-oriented lock endpoints: stats, manual MDB sync cycle (role: ``IsLockAdmin``).
"""
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from django.utils import timezone

from .models import AccessLog, DoorLock, LockStatus
from .permissions import IsLockAdmin
from .serializers import AccessLogSerializer
from .tasks import run_door_lock_sync_cycle, sync_door_lock_data


def _ok(data=None, message="OK"):
    return Response({"success": True, "data": data, "message": message}, status=status.HTTP_200_OK)


def _err(message, code=status.HTTP_400_BAD_REQUEST):
    return Response({"success": False, "message": message}, status=code)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsLockAdmin])
def door_lock_stats(request):
    """Aggregate counts for dashboards (maps LockStatus → online/offline wording)."""
    today = timezone.now().date()
    stats = {
        "total": DoorLock.objects.count(),
        "active": DoorLock.objects.filter(status=LockStatus.ACTIVE).count(),
        "inactive": DoorLock.objects.filter(status=LockStatus.INACTIVE).count(),
        "error": DoorLock.objects.filter(status=LockStatus.ERROR).count(),
        "online": DoorLock.objects.filter(status=LockStatus.ACTIVE).count(),
        "offline": DoorLock.objects.filter(status=LockStatus.INACTIVE).count(),
        "low_battery": DoorLock.objects.filter(
            battery_level__isnull=False,
            battery_level__lt=20,
        ).count(),
        "access_today": AccessLog.objects.filter(access_time__date=today).count(),
        "failed_today": AccessLog.objects.filter(
            access_time__date=today,
            success=False,
        ).count(),
    }
    return _ok(data=stats)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsLockAdmin])
def door_lock_access_logs(request, lock_id: int):
    try:
        lock = DoorLock.objects.select_related("room").get(pk=lock_id)
    except DoorLock.DoesNotExist:
        return _err("Door lock not found", status.HTTP_404_NOT_FOUND)

    logs = (
        AccessLog.objects.filter(lock=lock)
        .select_related("user")
        .order_by("-access_time")[:50]
    )
    ser = AccessLogSerializer(logs, many=True)
    return _ok(data=ser.data)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsLockAdmin])
def sync_door_locks_now(request):
    """
    Run one MDB + heartbeat cycle in-process (can take several seconds).

    For heavy DBs, switch to ``sync_door_lock_data.delay()`` from a task queue instead.
    """
    try:
        result = run_door_lock_sync_cycle()
    except Exception as exc:
        return Response(
            {"success": False, "message": str(exc)},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    return _ok(
        data=result,
        message="Door lock sync cycle completed.",
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsLockAdmin])
def sync_door_locks_async(request):
    """Enqueue Celery task ``sync_door_lock_data`` (returns task id)."""
    async_result = sync_door_lock_data.delay()
    return _ok(data={"task_id": str(async_result.id)}, message="Sync task queued.")
