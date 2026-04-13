"""Strip null bytes and other unsafe fragments from query strings (GET)."""
from __future__ import annotations

from django.utils.deprecation import MiddlewareMixin

from apps.core.validators import strip_null_bytes


class SanitizeQueryMiddleware(MiddlewareMixin):
    """Defence-in-depth for cache / log oddities; ORM still parameterizes SQL."""

    def process_request(self, request):
        if not request.GET:
            return None
        try:
            if hasattr(request.GET, "_mutable"):
                request.GET._mutable = True
            for key in list(request.GET.keys()):
                raw = request.GET.getlist(key)
                cleaned = [strip_null_bytes(v) if isinstance(v, str) else v for v in raw]
                request.GET.setlist(key, cleaned)
        except Exception:
            pass
        return None
