"""
Custom permissions for accounts app - owner-only and role-based.
"""
from rest_framework import permissions

from .models import UserRole


class IsOwnerOrReadOnly(permissions.BasePermission):
    """Allow full access to owner; read-only for others (e.g. profile)."""

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return getattr(obj, "user_id", None) == request.user.pk or getattr(
            obj, "pk", None
        ) == request.user.pk


class IsProfileOwner(permissions.BasePermission):
    """Only the user can read/update their own profile (for /me)."""

    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        return obj.pk == request.user.pk


def role_required(*roles: str):
    """Return a permission class that allows only given roles."""

    class RoleRequired(permissions.BasePermission):
        def has_permission(self, request, view):
            if not request.user or not request.user.is_authenticated:
                return False
            return getattr(request.user, "role", None) in roles

    return RoleRequired


# Convenience classes for common roles
IsSuperAdmin = role_required(UserRole.SUPER_ADMIN)
IsManagerOrAbove = role_required(UserRole.SUPER_ADMIN, UserRole.MANAGER)
IsStaff = role_required(
    UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.RECEPTIONIST, UserRole.MAINTENANCE
)
