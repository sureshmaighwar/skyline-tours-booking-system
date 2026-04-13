"""
Door locks — RBAC from apps.core.permissions (not generic is_staff).
"""
from django.utils import timezone
from rest_framework import permissions

from apps.accounts.models import UserRole
from apps.bookings.models import Reservation
from apps.core.permissions import _user_role, role_has


class IsLockAdmin(permissions.BasePermission):
    """Roles that may list locks / admin lock UI (door_locks.view)."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        r = _user_role(request.user)
        if r == UserRole.SUPER_ADMIN.value:
            return True
        return role_has(r, "door_locks", "view")


class IsOwnerOfBookingForRoom(permissions.BasePermission):
    """User has an active booking for the lock's room covering today."""

    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        lock = obj if hasattr(obj, "room_id") else getattr(view, "lock", None)
        if not lock:
            return False
        room = getattr(lock, "room", None)
        if not room:
            return False
        today = timezone.now().date()
        return Reservation.objects.filter(
            room=room,
            user=request.user,
            canceled=False,
            confirmed=True,
            check_in__lte=today,
            check_out__gt=today,
        ).exists()


class IsAdminDoorLockManager(permissions.BasePermission):
    """Configure locks: super_admin or manager only."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, "is_superuser", False):
            return True
        r = _user_role(request.user)
        return r in (UserRole.SUPER_ADMIN.value, UserRole.MANAGER.value)


def user_can_access_lock(user, lock) -> bool:
    """Unlock / lock: roles with door_locks access, or guest with active stay for this room."""
    if not user or not user.is_authenticated:
        return False
    r = _user_role(user)
    if r == UserRole.SUPER_ADMIN.value:
        return True
    if role_has(r, "door_locks", "unlock") or role_has(r, "door_locks", "lock"):
        return True
    if not lock or not lock.room_id:
        return False
    today = timezone.now().date()
    return Reservation.objects.filter(
        room=lock.room,
        user=user,
        canceled=False,
        confirmed=True,
        check_in__lte=today,
        check_out__gt=today,
    ).exists()
