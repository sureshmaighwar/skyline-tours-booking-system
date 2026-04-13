"""Security and observability middleware (JWT, RBAC, rate limits, tracing, CORS docs)."""

from apps.core.middleware.authentication import JWTAuthenticationMiddleware
from apps.core.middleware.authorization import RoleBasedAccessMiddleware, RoleContextMiddleware
from apps.core.middleware.cors import DEFAULT_CORS_PREFLIGHT_MAX_AGE, get_preflight_max_age
from apps.core.middleware.rate_limiting import RateLimitMiddleware
from apps.core.middleware.request_logging import (
    FailedLoginLoggingMiddleware,
    RequestIDMiddleware,
    RequestLoggingMiddleware,
)
from apps.core.middleware.sanitization import SanitizeQueryMiddleware

__all__ = [
    "DEFAULT_CORS_PREFLIGHT_MAX_AGE",
    "get_preflight_max_age",
    "FailedLoginLoggingMiddleware",
    "JWTAuthenticationMiddleware",
    "RateLimitMiddleware",
    "RequestIDMiddleware",
    "RequestLoggingMiddleware",
    "RoleBasedAccessMiddleware",
    "RoleContextMiddleware",
    "SanitizeQueryMiddleware",
]
