"""
Custom permissions for reservations app — delegates to apps.core.permissions RBAC.
"""
from rest_framework import permissions

from apps.core.permissions import IsRoleAdminOrManager


class IsReservationOwner(permissions.BasePermission):
    """Only the reservation owner can access the object."""

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
        return getattr(obj, "user_id", None) == request.user.pk


# Backward compatibility
IsBookingOwner = IsReservationOwner


class IsAdminOrManager(IsRoleAdminOrManager):
    """Allow ``super_admin`` or ``manager`` (narrow staff — not all is_staff)."""
