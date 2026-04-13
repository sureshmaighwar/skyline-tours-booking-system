"""
DRF throttle classes aligned with ``apps.core.middleware.rate_limiting`` buckets.

Uses ``ScopedRateThrottle`` + ``throttle_scope`` on views where finer control is needed.
Cache failures are treated as **allow** so Redis outages do not take down the API.
"""
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, SimpleRateThrottle, UserRateThrottle


class CacheResilientThrottleMixin:
    """If cache (e.g. Redis) is unavailable, allow the request instead of returning 500."""

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            return True


class PublicRateThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """General anonymous API traffic (aligns with middleware ``general`` bucket)."""

    scope = "anon"
    rate = "100/m"


class AuthenticatedRateThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """Authenticated users — high ceiling; middleware still applies per-route limits."""

    scope = "user"
    rate = "100/m"


class AuthEndpointRateThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """Auth endpoints (login, register, token) — per IP."""

    scope = "auth_anon"
    rate = "10/m"


class AuthUserEndpointRateThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """Authenticated calls to sensitive auth views (aligns with ``DEFAULT_THROTTLE_RATES['auth_user']``)."""

    scope = "auth_user"
    rate = "100/m"


class ReservationCreateRateThrottle(CacheResilientThrottleMixin, SimpleRateThrottle):
    """POST create reservation — per identity (IP)."""

    scope = "reservation_create"
    rate = "5/m"

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        if not ident:
            return None
        return self.cache_format % {"scope": self.scope, "ident": ident}


BookingCreateRateThrottle = ReservationCreateRateThrottle


class AdminAPIRateThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    scope = "admin_api"
    rate = "50/m"


class LockControlThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    scope = "lock_control"
    rate = "10/m"


class PasswordResetRateThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    scope = "password_reset"
    rate = "5/m"


class TokenRefreshRateThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    scope = "token_refresh"
    rate = "10/m"


class SystemHealthUserThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """Limit polling of monitoring endpoints; super admins are not throttled."""

    scope = "system_health"
    rate = "10/m"

    def allow_request(self, request, view):
        user = getattr(request, "user", None)
        if user and user.is_authenticated:
            try:
                from apps.accounts.models import UserRole

                if getattr(user, "role", None) == UserRole.SUPER_ADMIN.value:
                    return True
            except Exception:
                pass
        return super().allow_request(request, view)


class ScopedEndpointThrottle(CacheResilientThrottleMixin, ScopedRateThrottle):
    """Use with ``throttle_scope`` on views; rates live in ``REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']``."""

    pass
