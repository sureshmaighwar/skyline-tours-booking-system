"""
Rooms app — re-export RBAC helpers from core.
"""
from apps.core.permissions import IsRoleAdminOrManager as IsAdminOrManager

__all__ = ["IsAdminOrManager"]
