"""
Custom permissions for bookings app.
"""
from rest_framework import permissions
from apps.accounts.models import UserRole


class IsBookingOwner(permissions.BasePermission):
    """Only the booking owner can access (for cancel, payment, confirm, invoice)."""

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
        return getattr(obj, "user_id", None) == request.user.pk


class IsAdminOrManager(permissions.BasePermission):
    """Allow staff or role super_admin / manager (for admin update booking)."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_staff:
            return True
        role = getattr(request.user, "role", None)
        return role in (UserRole.SUPER_ADMIN, UserRole.MANAGER)
