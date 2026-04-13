"""
Backward-compatible imports — implementation lives in ``apps.core.middleware``.
"""
from apps.core.middleware.authentication import JWTAuthenticationMiddleware as JWTRequestUserMiddleware
from apps.core.middleware.authorization import RoleBasedAccessMiddleware, RoleContextMiddleware
from apps.core.middleware.rate_limiting import RateLimitMiddleware

__all__ = [
    "JWTRequestUserMiddleware",
    "RateLimitMiddleware",
    "RoleContextMiddleware",
    "RoleBasedAccessMiddleware",
]
