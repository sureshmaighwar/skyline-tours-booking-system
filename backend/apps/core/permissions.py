"""
Role-based access control (RBAC) for Stayline / FinalDB.

``user_type.type`` stores slugs (``super_admin``, ``manager``, …) — never display names.
Display labels map to slugs via ``UserRole`` (e.g. Super Admin → ``super_admin``).

Views should set ``rbac_resource`` (and optionally ``rbac_action_map``, ``allow_guest``).

Admin dashboard routes (``/api/admin/``) use ``IsAdminDashboardUser`` for coarse access
(super_admin, manager, receptionist); destructive actions (e.g. delete customer/employee/room)
are further restricted to super_admin in those viewsets.
"""
from __future__ import annotations

from rest_framework import permissions

from apps.accounts.models import UserRole

# --- Permission matrix: role slug -> resource -> allowed action tokens ---
ROLE_PERMISSIONS: dict[str, dict[str, list[str]]] = {
    UserRole.SUPER_ADMIN.value: {
        "users": ["view", "create", "update", "delete"],
        "rooms": ["view", "create", "update", "delete", "update_status"],
        "reservations": ["view", "create", "update", "delete", "cancel", "refund"],
        "staff": ["view", "create", "update", "delete"],
        "reports": ["view", "export"],
        "settings": ["view", "update"],
        "door_locks": ["view", "unlock", "lock", "configure"],
        "maintenance": ["view", "create", "update", "delete", "complete"],
        "transactions": ["view", "refund", "create"],
        "profile": ["view", "update"],
        "tasks": ["view", "update"],
    },
    UserRole.MANAGER.value: {
        "users": ["view"],
        "rooms": ["view", "create", "update", "update_status"],
        "reservations": ["view", "create", "update", "cancel"],
        "staff": ["view", "create", "update"],
        "reports": ["view", "export"],
        "settings": ["view"],
        "door_locks": ["view", "unlock", "lock"],
        "maintenance": ["view", "create", "update"],
        "transactions": ["view"],
        "profile": ["view", "update"],
        "tasks": ["view", "update"],
    },
    UserRole.RECEPTIONIST.value: {
        "users": ["view"],
        "rooms": ["view"],
        "reservations": ["view", "create", "update", "cancel"],
        "staff": ["view"],
        "reports": ["view"],
        "door_locks": ["view", "unlock"],
        "maintenance": ["view", "create"],
        "transactions": ["view", "create"],
        "profile": ["view", "update"],
        "tasks": ["view", "update"],
    },
    UserRole.CUSTOMER.value: {
        "reservations": ["view_own", "create_own", "cancel_own"],
        "rooms": ["view"],
        "profile": ["view", "update"],
        "transactions": ["view"],
    },
    UserRole.STAFF.value: {
        "rooms": ["view"],
        "reservations": ["view"],
        "tasks": ["view", "update"],
        "profile": ["view", "update"],
    },
    UserRole.HOUSEKEEPING.value: {
        "rooms": ["view", "update_status"],
        "maintenance": ["view", "create"],
        "tasks": ["view", "update"],
        "profile": ["view", "update"],
    },
    UserRole.MAINTENANCE.value: {
        "rooms": ["view", "update_status"],
        "maintenance": ["view", "create", "update", "complete"],
        "tasks": ["view", "update"],
        "profile": ["view", "update"],
    },
}


def _user_role(user) -> str | None:
    if not user or not getattr(user, "is_authenticated", False):
        return None
    # Prefer User.role (slug) — same as middleware; never use raw user_types.type ("Customer").
    r = getattr(user, "role", None)
    if r:
        return r
    if getattr(user, "user_type_id", None) and getattr(user, "user_type", None):
        from apps.accounts.models import role_slug_from_db_type

        return role_slug_from_db_type(user.user_type.type)
    return UserRole.CUSTOMER.value


def role_has(role: str | None, resource: str, action: str) -> bool:
    if not role:
        return False
    if role == UserRole.SUPER_ADMIN.value:
        return True
    allowed = ROLE_PERMISSIONS.get(role, {}).get(resource, [])
    return action in allowed


def staff_may_access_all_reservations(user) -> bool:
    """Front-desk roles that may retrieve/update any reservation (not only own)."""
    r = _user_role(user)
    return r in (
        UserRole.SUPER_ADMIN.value,
        UserRole.MANAGER.value,
        UserRole.RECEPTIONIST.value,
    )


def _infer_resource(view) -> str:
    explicit = getattr(view, "rbac_resource", None)
    if explicit:
        return explicit
    qs = getattr(view, "queryset", None)
    if qs is not None and hasattr(qs, "model"):
        name = qs.model.__name__.lower()
        return {
            "reservation": "reservations",
            "room": "rooms",
            "user": "users",
            "maintenanceschedule": "maintenance",
            "doorlock": "door_locks",
            "accesslog": "door_locks",
            "transactionlog": "transactions",
        }.get(name, name)
    return "unknown"


def _drf_action_to_matrix_action(view, role: str | None) -> str:
    action = getattr(view, "action", None) or "list"
    resource = _infer_resource(view)
    custom = getattr(view, "rbac_action_map", None) or {}
    if action in custom:
        return custom[action]

    if resource == "rooms":
        if action == "availability":
            return "update_status"

    if resource == "maintenance":
        if action == "complete":
            return "complete"
        if action == "cancel":
            return "update"

    if resource == "reservations":
        if action == "cancel":
            return "cancel_own" if role == UserRole.CUSTOMER.value else "cancel"
        if action == "payment":
            return "view_own" if role == UserRole.CUSTOMER.value else "update"
        if action == "confirm":
            return "update"
        if action in ("hold", "release_hold"):
            return "update"
        if action in ("invoice", "link_account"):
            return "view_own" if role == UserRole.CUSTOMER.value else "view"

    mapping = {
        "list": "view",
        "retrieve": "view",
        "create": "create",
        "update": "update",
        "partial_update": "update",
        "destroy": "delete",
    }
    ma = mapping.get(action, action)
    if resource == "reservations" and role == UserRole.CUSTOMER.value:
        if ma == "view":
            return "view_own"
        if ma == "create":
            return "create_own"
    return ma


class RoleBasedPermission(permissions.BasePermission):
    """
    Declarative RBAC. Set on the view:

    - ``rbac_resource`` — e.g. ``rooms``, ``reservations``, ``maintenance``
    - ``allow_guest = True`` — unauthenticated POST create allowed (guest booking)
    - ``rbac_action_map`` — optional ``{view_action: matrix_action}``
    """

    def has_permission(self, request, view):
        action = getattr(view, "action", None) or "list"
        resource = _infer_resource(view)
        role = _user_role(request.user)

        if getattr(view, "allow_guest", False) and action == "create":
            if not request.user or not request.user.is_authenticated:
                return True

        if not request.user or not request.user.is_authenticated:
            return False

        if role == UserRole.SUPER_ADMIN.value:
            return True

        if resource == "rooms" and role in (
            UserRole.HOUSEKEEPING.value,
            UserRole.MAINTENANCE.value,
        ):
            if action in ("create", "destroy", "partial_update", "update"):
                return False

        matrix_action = _drf_action_to_matrix_action(view, role)
        if resource == "reservations" and action == "confirm" and role == UserRole.CUSTOMER.value:
            return False

        return role_has(role, resource, matrix_action)

    def has_object_permission(self, request, view, obj):
        role = _user_role(request.user)
        if not role:
            return False
        if role == UserRole.SUPER_ADMIN.value:
            return True
        resource = _infer_resource(view)
        action = getattr(view, "action", None) or "list"

        if resource == "reservations":
            uid = getattr(obj, "user_id", None)
            if role == UserRole.CUSTOMER.value:
                if uid != getattr(request.user, "id", None):
                    return False
                if action in ("retrieve", "invoice", "payment"):
                    return role_has(role, resource, "view_own")
                if action == "cancel":
                    return role_has(role, resource, "cancel_own")
                return True
            if staff_may_access_all_reservations(request.user):
                return True
            if uid == getattr(request.user, "id", None):
                return True
            return role_has(role, resource, "view")

        if resource == "transactions":
            rid = getattr(obj, "reservation_id", None)
            if not rid:
                return staff_may_access_all_reservations(request.user) and role_has(role, resource, "view")
            res = getattr(obj, "reservation", None)
            owner_id = getattr(res, "user_id", None) if res else None
            if owner_id is None:
                from apps.bookings.models import Reservation

                owner_id = Reservation.objects.filter(pk=rid).values_list("user_id", flat=True).first()
            if owner_id == getattr(request.user, "id", None):
                return role_has(role, resource, "view")
            return staff_may_access_all_reservations(request.user) and role_has(role, resource, "view")

        return True


class IsAuthenticatedOrReadOnly(permissions.IsAuthenticatedOrReadOnly):
    """GET/HEAD/OPTIONS without auth; unsafe methods require an authenticated user."""


class IsOwnerOrReadOnly(permissions.BasePermission):
    """Unsafe methods only when ``obj.user_id`` matches request user."""

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        uid = getattr(obj, "user_id", None)
        if uid is None:
            return False
        return bool(request.user and request.user.is_authenticated and request.user.pk == uid)


class IsAdminUser(permissions.BasePermission):
    """``super_admin`` or ``manager`` (``user_type``)."""

    def has_permission(self, request, view):
        r = _user_role(request.user)
        if not r:
            return False
        return r in (UserRole.SUPER_ADMIN.value, UserRole.MANAGER.value)


class IsRoleSuperAdmin(permissions.BasePermission):
    """Only ``super_admin``."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, "is_superuser", False):
            return True
        return _user_role(request.user) == UserRole.SUPER_ADMIN.value


class IsRoleAdminOrManager(permissions.BasePermission):
    """``super_admin`` or ``manager``."""

    def has_permission(self, request, view):
        r = _user_role(request.user)
        if not r:
            return False
        return r in (UserRole.SUPER_ADMIN.value, UserRole.MANAGER.value)


class IsRoleReceptionistOrHigher(permissions.BasePermission):
    """``super_admin``, ``manager``, or ``receptionist``."""

    def has_permission(self, request, view):
        r = _user_role(request.user)
        if not r:
            return False
        return r in (
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
        )


class IsRoleStaffMember(permissions.BasePermission):
    """All hotel staff roles (excludes customer)."""

    def has_permission(self, request, view):
        r = _user_role(request.user)
        if not r:
            return False
        if r == UserRole.SUPER_ADMIN.value:
            return True
        return r != UserRole.CUSTOMER.value and r in {
            x.value for x in UserRole if x != UserRole.CUSTOMER
        }


# Prompt / import-friendly aliases (prefer IsRole* in new code to avoid clashing with
# ``apps.admin.permissions.IsSuperAdmin`` when both are imported).
IsReceptionistOrHigher = IsRoleReceptionistOrHigher
IsStaffMember = IsRoleStaffMember


_DEFAULT_ROLE_MATRIX: dict[tuple[str, str], frozenset[str]] = {
    ("reservations", "read"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
            UserRole.CUSTOMER.value,
        }
    ),
    ("reservations", "write"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
        }
    ),
    ("rooms", "read"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
            UserRole.HOUSEKEEPING.value,
            UserRole.MAINTENANCE.value,
            UserRole.STAFF.value,
            UserRole.CUSTOMER.value,
        }
    ),
    ("rooms", "write"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.HOUSEKEEPING.value,
        }
    ),
    ("transactions", "read"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
            UserRole.CUSTOMER.value,
        }
    ),
    ("transactions", "write"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
        }
    ),
    ("locks", "read"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
            UserRole.CUSTOMER.value,
        }
    ),
    ("locks", "write"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
        }
    ),
    ("maintenance", "read"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.MAINTENANCE.value,
            UserRole.STAFF.value,
            UserRole.RECEPTIONIST.value,
            UserRole.HOUSEKEEPING.value,
        }
    ),
    ("maintenance", "write"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.MAINTENANCE.value,
            UserRole.STAFF.value,
        }
    ),
    ("admin", "read"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
        }
    ),
    ("admin", "write"): frozenset(
        {
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
        }
    ),
}


def HasPermission(app: str, action: str) -> type[permissions.BasePermission]:
    """Factory: coarse ``read`` / ``write`` checks (legacy)."""

    key = (app, action)
    allowed = _DEFAULT_ROLE_MATRIX.get(key, frozenset({UserRole.SUPER_ADMIN.value}))

    class _Permission(permissions.BasePermission):
        def has_permission(self, request, view):
            role = _user_role(request.user)
            if not role:
                return False
            if role == UserRole.SUPER_ADMIN.value:
                return True
            return role in allowed

    _Permission.__name__ = f"HasPermission_{app}_{action}"
    return _Permission


# Backward-compatible alias used by older viewsets
class LegacyRoleBasedPermission(permissions.BasePermission):
    """``required_roles`` on view — prefer :class:`RoleBasedPermission`."""

    def has_permission(self, request, view):
        role = _user_role(request.user)
        if not role:
            return False
        if role == UserRole.SUPER_ADMIN.value:
            return True
        required = getattr(view, "required_roles", None)
        if not required:
            return True
        allowed = {r.value if isinstance(r, UserRole) else str(r) for r in required}
        return role in allowed


# Deprecated name
RoleBasedPermissionLegacy = LegacyRoleBasedPermission
