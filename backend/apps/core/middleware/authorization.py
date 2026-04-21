"""
Role-based route access using ``accounts.User.user_type`` (FinalDB ``user_type.type``).

Coarse **prefix** checks only: object-level rules (e.g. customers see only their reservations)
are enforced in DRF querysets and permission classes (``IsOwnerOrReadOnly``, ``RoleBasedPermission``).

Roles (``UserRole``)::

    super_admin   — full ``/api/`` access
    manager       — rooms, reservations, transactions, locks, maintenance, admin/reports
    receptionist  — reservations, locks (check-in/out), supporting read APIs;
                    admin booking routes only under ``/api/admin/reservations/`` and
                    ``/api/admin/bookings/`` (not ``/api/admin/stats/`` etc. — those stay manager+)
    customer      — browse rooms, own reservations/transactions/locks as views allow
    staff         — maintenance workflows
    housekeeping  — room listings/status (rooms API)
    maintenance   — maintenance schedules + room context

``OPTIONS`` is always allowed (CORS preflight). Integration routes under ``/api/integrations/``
skip this middleware (they use their own credentials).
"""
from __future__ import annotations

from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin

from apps.accounts.models import UserRole, role_slug_from_db_type


def _role_str(request) -> str | None:
    user = getattr(request, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        return None
    role = getattr(user, "role", None)
    if role:
        return role
    if getattr(user, "user_type_id", None) and getattr(user, "user_type", None):
        return role_slug_from_db_type(user.user_type.type)
    return UserRole.CUSTOMER.value


class RoleContextMiddleware(MiddlewareMixin):
    """Attach ``request.user_role`` (string) for logging, throttles, and permission helpers."""

    def process_request(self, request):
        request.user_role = _role_str(request)
        return None


class RoleBasedAccessMiddleware(MiddlewareMixin):
    """
    Block requests whose URL prefix is not allowed for the caller's ``user_type``.

    Anonymous users may only hit explicitly public routes (guest browsing, auth, contact,
    guest reservation create on collection POST, transaction type/source lookups).
    """

    _PUBLIC_GET_PREFIXES = (
        "/api/rooms/",
        "/api/health/",
        "/api/faqs/",
    )

    # role -> URL prefixes that role may access (any HTTP method unless narrowed elsewhere)
    _ROLE_ALLOWED_PREFIXES: dict[str, frozenset[str]] = {
        UserRole.SUPER_ADMIN.value: frozenset({"/api/"}),
        UserRole.MANAGER.value: frozenset(
            {
                "/api/rooms/",
                "/api/reservations/",
                "/api/transactions/",
                "/api/locks/",
                "/api/maintenance/",
                "/api/contact/",
                "/api/faqs/",
                "/api/admin/",
            }
        ),
        UserRole.RECEPTIONIST.value: frozenset(
            {
                "/api/rooms/",
                "/api/reservations/",
                "/api/transactions/",
                "/api/locks/",
                "/api/contact/",
                "/api/faqs/",
                # Admin reservation/booking CRUD (same ViewSet as manager); not full /api/admin/ (see stats test).
                "/api/admin/reservations",
                "/api/admin/bookings",
            }
        ),
        UserRole.CUSTOMER.value: frozenset(
            {
                "/api/rooms/",
                "/api/reservations/",
                "/api/transactions/",
                "/api/locks/",
                "/api/contact/",
                "/api/faqs/",
            }
        ),
        UserRole.MAINTENANCE.value: frozenset(
            {
                "/api/maintenance/",
                "/api/rooms/",
                "/api/contact/",
                "/api/faqs/",
            }
        ),
        UserRole.STAFF.value: frozenset(
            {
                "/api/maintenance/",
                "/api/rooms/",
                "/api/contact/",
                "/api/faqs/",
            }
        ),
        UserRole.HOUSEKEEPING.value: frozenset(
            {
                "/api/rooms/",
                "/api/contact/",
                "/api/faqs/",
            }
        ),
    }

    def _is_public_get(self, request) -> bool:
        if request.method not in ("GET", "HEAD"):
            return False
        path = request.path or ""
        return any(path.startswith(p) for p in self._PUBLIC_GET_PREFIXES)

    def _allows_anonymous(self, request) -> bool:
        """
        Guest browsing, auth, contact, metrics, and guest reservation create (POST collection).
        """
        path = request.path or ""
        method = request.method or ""

        if method == "OPTIONS":
            return True
        if path.startswith("/api/auth/"):
            return True
        if path.startswith("/api/contact/"):
            return True
        # Payment gateway callbacks (signature verified in view)
        if path.startswith("/api/transactions/") and "webhook" in path.lower():
            return True
        # Read-only ledger lookups (DRF AllowAny on TransactionTypeViewSet / TransactionSourceViewSet)
        if method in ("GET", "HEAD") and (
            path.startswith("/api/transactions/types")
            or path.startswith("/api/transactions/sources")
        ):
            return True
        if path.startswith("/api/integrations/"):
            return True
        if path in ("/metrics/", "/metrics"):
            return True

        # Guest reservation create only (no anonymous list/detail — login required for reads)
        if path.startswith("/api/reservations"):
            if method == "POST":
                p = path.rstrip("/")
                return p.endswith("/reservations")
            return False

        if method in ("GET", "HEAD") and any(path.startswith(p) for p in self._PUBLIC_GET_PREFIXES):
            return True

        # Public health (also registered at /api/health/ in urls)
        if method in ("GET", "HEAD") and path.startswith("/api/health"):
            return True

        return False

    def _path_allowed_for_role(self, path: str, role: str) -> bool:
        allowed = self._ROLE_ALLOWED_PREFIXES.get(role)
        if allowed is None:
            allowed = self._ROLE_ALLOWED_PREFIXES[UserRole.CUSTOMER.value]
        if role == UserRole.SUPER_ADMIN.value:
            return path.startswith("/api/")
        return any(path.startswith(p) for p in allowed)

    def process_request(self, request):
        path = request.path or ""
        if not path.startswith("/api/"):
            return None
        if path.startswith("/api/integrations/"):
            return None
        if request.method == "OPTIONS":
            return None
        if self._is_public_get(request):
            return None
        if self._allows_anonymous(request):
            return None

        user = getattr(request, "user", None)
        role = getattr(request, "user_role", None) or _role_str(request)

        if not user or not getattr(user, "is_authenticated", False):
            return JsonResponse(
                {
                    "success": False,
                    "data": None,
                    "message": "Authentication credentials were not provided.",
                },
                status=401,
            )

        if role is None:
            role = UserRole.CUSTOMER.value

        if not self._path_allowed_for_role(path, role):
            return JsonResponse(
                {
                    "success": False,
                    "data": None,
                    "message": "You do not have permission to access this resource.",
                },
                status=403,
            )
        return None
