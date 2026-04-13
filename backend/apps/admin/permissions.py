"""
Admin dashboard permissions.
- All endpoints: IsAdminUser or role in (super_admin, manager, receptionist).
- Customer role change: super_admin only.
- Settings update: super_admin only.
"""
from rest_framework import permissions
from apps.accounts.models import UserRole


class IsAdminDashboardUser(permissions.BasePermission):
    """Allow super_admin, manager, or receptionist (``user_type`` slug — not generic is_staff)."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        role = getattr(request.user, "role", None)
        return role in (
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
        )


class IsSuperAdmin(permissions.BasePermission):
    """Only super_admin (or is_superuser) can perform the action."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, "is_superuser", False):
            return True
        return getattr(request.user, "role", None) == UserRole.SUPER_ADMIN.value
