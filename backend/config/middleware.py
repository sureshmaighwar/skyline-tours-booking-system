"""
Custom middleware - JWT validation, rate limiting, role context.
"""
import time
from django.core.cache import cache
from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin

# 100 requests per 15 min for anonymous, 1000 for authenticated
RATE_ANON = (100, 900)   # 100 per 900 seconds
RATE_AUTH = (1000, 900)
CACHE_PREFIX = "rl:"


def _get_client_key(request):
    """Identify client for rate limiting (IP + optional user id)."""
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    ip = (xff.split(",")[0].strip() if xff else None) or request.META.get("REMOTE_ADDR", "unknown")
    if getattr(request, "user", None) and request.user.is_authenticated:
        return f"{CACHE_PREFIX}auth:{request.user.pk}"
    return f"{CACHE_PREFIX}anon:{ip}"


class JWTRequestUserMiddleware(MiddlewareMixin):
    """
    For /api/ requests, set request.user from JWT if Authorization: Bearer <token>.
    Runs after AuthenticationMiddleware; JWT is used so rate limit can treat authenticated API calls correctly.
    """

    def process_request(self, request):
        if not request.path.startswith("/api/"):
            return None
        auth_header = request.META.get("HTTP_AUTHORIZATION")
        if not auth_header or not auth_header.startswith("Bearer "):
            return None
        token = auth_header[7:].strip()
        if not token:
            return None
        try:
            from rest_framework_simplejwt.authentication import JWTAuthentication
            from rest_framework.request import Request
            drf_request = Request(request)
            auth = JWTAuthentication()
            result = auth.authenticate(drf_request)
            if result:
                request.user, request.auth = result
        except Exception:
            pass
        return None


class RateLimitMiddleware(MiddlewareMixin):
    """
    Global rate limit: 100 req/15min public, 1000 req/15min authenticated.
    Only applies to /api/ paths. Uses Redis/cache.
    """

    def process_request(self, request):
        if not request.path.startswith("/api/"):
            return None
        key = _get_client_key(request)
        limit, window = RATE_AUTH if (getattr(request, "user", None) and request.user.is_authenticated) else RATE_ANON
        now = time.time()
        cache_key = f"{key}:{int(now // window)}"
        try:
            count = cache.get(cache_key, 0)
            if count >= limit:
                return JsonResponse(
                    {"detail": "Request limit exceeded. Try again later."},
                    status=429,
                )
            cache.set(cache_key, count + 1, timeout=window * 2)
        except Exception:
            pass
        return None


class RoleContextMiddleware(MiddlewareMixin):
    """
    Attach user role to request for use in views/logging.
    Does not enforce permissions; use DRF permission classes for that.
    """

    def process_request(self, request):
        if hasattr(request, "user") and request.user.is_authenticated:
            request.user_role = getattr(request.user, "role", None)
        else:
            request.user_role = None
        return None
