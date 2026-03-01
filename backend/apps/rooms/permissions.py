"""
Custom permissions for rooms app - admin or manager only for write operations.
"""
from rest_framework import permissions

from apps.accounts.models import UserRole


class IsAdminOrManager(permissions.BasePermission):
    """
    Allow only staff (Django is_staff) or role super_admin / manager.
    Used for room create, update, delete.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_staff:
            return True
        role = getattr(request.user, "role", None)
        return role in (UserRole.SUPER_ADMIN, UserRole.MANAGER)
