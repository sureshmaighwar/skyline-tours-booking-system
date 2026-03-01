"""
DRF throttle classes: public 100/m, authenticated 1000/m, lock control 10/m, password reset 5/m.
Use on views or globally via REST_FRAMEWORK['DEFAULT_THROTTLE_CLASSES'].
Rates use DRF format: num/duration where duration is s|m|h|d (single letter only).
"""
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle, SimpleRateThrottle


class PublicRateThrottle(AnonRateThrottle):
    """100 requests per minute for unauthenticated (public endpoints)."""
    rate = "100/m"
    scope = "anon"


class AuthenticatedRateThrottle(UserRateThrottle):
    """1000 requests per minute for authenticated users."""
    rate = "1000/m"
    scope = "user"


class LockControlThrottle(UserRateThrottle):
    """10 requests per minute for lock control (unlock/lock)."""
    rate = "10/m"
    scope = "lock_control"


class PasswordResetRateThrottle(AnonRateThrottle):
    """5 requests per minute for password reset."""
    rate = "5/m"
    scope = "password_reset"
