"""
Per-route rate limits using Django cache (sliding minute buckets).

Buckets (per client key: authenticated ``user_id`` else client IP)::

    /api/auth/*                         — 10 requests / minute
    POST /api/reservations/ (create)    — 5 requests / minute
    /api/admin/*                        — 50 requests / minute
    other /api/*                        — 100 requests / minute

Non-API paths are not limited. **Fails open** if cache raises (Redis down) so legitimate traffic
is not hard-blocked. On limit: **429** with ``Retry-After`` (seconds until window reset).
"""
from __future__ import annotations

import re
import time

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin

# (scope_name, max_requests, window_seconds)
_AUTH_SCOPE = ("auth", 10, 60)
_RESERVATION_CREATE_SCOPE = ("reservation_create", 5, 60)
_ADMIN_SCOPE = ("admin", 50, 60)
_GENERAL_SCOPE = ("general", 100, 60)

_CACHE_PREFIX = "rl:v4:"

_RESERVATION_CREATE_POST = re.compile(r"^/api/reservations/?$")


def _client_ident(request) -> str:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    ip = (xff.split(",")[0].strip() if xff else None) or request.META.get("REMOTE_ADDR", "unknown")
    user = getattr(request, "user", None)
    if user and getattr(user, "is_authenticated", False):
        return f"u:{user.pk}"
    return f"ip:{ip}"


def _scope_for_request(request) -> tuple[str, int, int]:
    path = request.path or ""
    method = request.method or ""
    if path.startswith("/api/auth/"):
        return _AUTH_SCOPE
    if path.startswith("/api/admin/"):
        return _ADMIN_SCOPE
    if method == "POST" and _RESERVATION_CREATE_POST.match(path):
        return _RESERVATION_CREATE_SCOPE
    if path.startswith("/api/"):
        return _GENERAL_SCOPE
    return ("skip", 999999999, 60)


class RateLimitMiddleware(MiddlewareMixin):
    """Enforce cache-backed rate limits; 429 + Retry-After when exceeded."""

    def process_request(self, request):
        if not getattr(settings, "RATE_LIMITING_ENABLED", True):
            return None
        scope_name, limit, window = _scope_for_request(request)
        if scope_name == "skip":
            return None
        ident = _client_ident(request)
        now = time.time()
        bucket = int(now // window)
        key = f"{_CACHE_PREFIX}{scope_name}:{ident}:{bucket}"
        try:
            count = cache.get(key, 0)
            if count >= limit:
                retry_after = int(window - (now % window)) or window
                return JsonResponse(
                    {
                        "success": False,
                        "data": None,
                        "message": "Rate limit exceeded. Please try again later.",
                    },
                    status=429,
                    headers={
                        "Retry-After": str(retry_after),
                        "X-RateLimit-Limit": str(limit),
                        "X-RateLimit-Remaining": "0",
                    },
                )
            cache.set(key, count + 1, timeout=window * 2)
        except Exception:
            pass
        return None
