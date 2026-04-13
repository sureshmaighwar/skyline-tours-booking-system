"""
Rate limiting and account lockout for auth endpoints.
When Redis/cache is down, throttling is skipped (request allowed) to avoid 500s.
"""
from django.core.cache import cache
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle

# OAuth: per-client burst limit (complements DRF AuthAnonThrottle)
OAUTH_RATE_LIMIT = 10
OAUTH_RATE_WINDOW_SECONDS = 60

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


def check_oauth_rate_limit(identifier: str, limit: int = OAUTH_RATE_LIMIT, window: int = OAUTH_RATE_WINDOW_SECONDS) -> bool:
    """
    Return True if the request is allowed, False if rate limit exceeded.
    Uses cache counter; if cache is unavailable, allow (fail-open, same spirit as CacheResilientThrottleMixin).
    """
    key = f"oauth_rate_limit:{identifier}"
    try:
        current = cache.get(key, 0)
        if current >= limit:
            return False
        cache.set(key, current + 1, timeout=window)
        return True
    except Exception:
        return True


def oauth_client_ip(request) -> str:
    """Best-effort client IP (supports X-Forwarded-For behind a reverse proxy)."""
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return (request.META.get("REMOTE_ADDR") or "").strip()


class CacheResilientThrottleMixin:
    """If cache (e.g. Redis) is down, allow the request instead of returning 500."""

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            return True


class AuthAnonThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """Uses ``REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['auth_anon']`` (do not hardcode rate here)."""

    scope = "auth_anon"


class AuthUserThrottle(CacheResilientThrottleMixin, UserRateThrottle):
    """Uses ``REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['auth_user']``."""

    scope = "auth_user"


class PasswordResetThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """Uses ``REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['password_reset']``."""

    scope = "password_reset"
