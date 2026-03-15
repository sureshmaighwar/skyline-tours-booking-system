"""
DRF throttle classes: public 100/m, authenticated 1000/m, lock control 10/m, password reset 5/m.
Use on views or globally via REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'].
Rates use DRF format: num/duration where duration is s|m|h|d (single letter only).
When Redis/cache is down, throttling is skipped to avoid 500s.
"""
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle, SimpleRateThrottle


class CacheResilientThrottleMixin:
    """If cache (e.g. Redis) is down, allow the request instead of returning 500."""

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            return True


class PublicRateThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """100 requests per minute for unauthenticated (public endpoints)."""
    rate = "100/m"
    scope = "anon"


class AuthenticatedRateThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """1000 requests per minute for authenticated users."""
    rate = "1000/m"
    scope = "user"


class LockControlThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """10 requests per minute for lock control (unlock/lock)."""
    rate = "10/m"
    scope = "lock_control"


class PasswordResetRateThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """5 requests per minute for password reset."""
    rate = "5/m"
    scope = "password_reset"
