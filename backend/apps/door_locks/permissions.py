"""
Permissions for door_locks: admin only or owner of current booking for room.
"""
from rest_framework import permissions
from django.utils import timezone
from apps.accounts.models import UserRole
from apps.bookings.models import Booking, BookingStatus


class IsLockAdmin(permissions.BasePermission):
    """Staff or role super_admin, manager, receptionist."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_staff:
            return True
        role = getattr(request.user, "role", None)
        return role in (UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.RECEPTIONIST)


class IsOwnerOfBookingForRoom(permissions.BasePermission):
    """User has an active (confirmed, paid) booking for the lock's room covering today."""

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
        return Booking.objects.filter(
            room=room,
            user=request.user,
            booking_status=BookingStatus.CONFIRMED,
            check_in_date__lte=today,
            check_out_date__gt=today,
        ).exists()


def user_can_access_lock(user, lock):
    """Check if user can unlock/lock: admin or owner of current booking for this room."""
    if not user or not user.is_authenticated:
        return False
    if user.is_staff:
        return True
    role = getattr(user, "role", None)
    if role in (UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.RECEPTIONIST):
        return True
    if not lock or not lock.room_id:
        return False
    today = timezone.now().date()
    return Booking.objects.filter(
        room=lock.room,
        user=user,
        booking_status=BookingStatus.CONFIRMED,
        check_in_date__lte=today,
        check_out_date__gt=today,
    ).exists()
