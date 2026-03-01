"""
Rate limiting and account lockout for auth endpoints.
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
    key = get_lockout_key(identifier)
    count = cache.get(key, 0) + 1
    cache.set(key, count, timeout=LOCKOUT_DURATION_SECONDS)
    return count


def clear_failed_logins(identifier: str) -> None:
    cache.delete(get_lockout_key(identifier))


def is_locked_out(identifier: str) -> bool:
    return cache.get(get_lockout_key(identifier), 0) >= LOCKOUT_COUNT


class AuthAnonThrottle(AnonRateThrottle):
    """100 requests per minute for anonymous (public auth endpoints)."""
    rate = "100/m"
    scope = "auth_anon"


class AuthUserThrottle(UserRateThrottle):
    """1000 requests per minute for authenticated users."""
    rate = "1000/m"
    scope = "auth_user"


class PasswordResetThrottle(AnonRateThrottle):
    """5 requests per minute for forgot-password."""
    rate = "5/m"
    scope = "password_reset"
