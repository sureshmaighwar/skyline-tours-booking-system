"""
Rate limiting and account lockout for auth endpoints.
When Redis/cache is down, throttling is skipped (request allowed) to avoid 500s.
"""
from django.core.cache import cache
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle

# Cache key prefix for failed login attempts (by email)
LOCKOUT_CACHE_PREFIX = "auth_failed:"
LOCKOUT_COUNT = 5
LOCKOUT_DURATION_SECONDS = 15 * 60  # 15 minutes


def get_lockout_key(identifier: str) -> str:
    return f"{LOCKOUT_CACHE_PREFIX}{identifier}"


def record_failed_login(identifier: str) -> int:
    """Record a failed login; return current fail count."""
    try:
        key = get_lockout_key(identifier)
        count = cache.get(key, 0) + 1
        cache.set(key, count, timeout=LOCKOUT_DURATION_SECONDS)
        return count
    except Exception:
        return 0


def clear_failed_logins(identifier: str) -> None:
    try:
        cache.delete(get_lockout_key(identifier))
    except Exception:
        pass


def is_locked_out(identifier: str) -> bool:
    try:
        return cache.get(get_lockout_key(identifier), 0) >= LOCKOUT_COUNT
    except Exception:
        return False


class CacheResilientThrottleMixin:
    """If cache (e.g. Redis) is down, allow the request instead of returning 500."""

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            return True


class AuthAnonThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """100 requests per minute for anonymous (public auth endpoints)."""
    rate = "100/m"
    scope = "auth_anon"


class AuthUserThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """1000 requests per minute for authenticated users."""
    rate = "1000/m"
    scope = "auth_user"


class PasswordResetThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """5 requests per minute for forgot-password."""
    rate = "5/m"
    scope = "password_reset"
