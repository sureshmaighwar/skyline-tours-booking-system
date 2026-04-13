"""
CORS is implemented by **django-cors-headers** (``corsheaders.middleware.CorsMiddleware``).

Project policy (configure in ``config/settings.py``, values often from ``.env``)::

    CORS_ALLOWED_ORIGINS       — comma-separated list (no secrets)
    CORS_ALLOW_CREDENTIALS     — ``True`` (cookies / Authorization with credentialed XHR)
    CORS_PREFLIGHT_MAX_AGE     — ``86400`` (24h ``Access-Control-Max-Age`` for preflight cache)

This module exposes the default preflight max-age constant for imports and documentation.
"""

# Seconds — ``Access-Control-Max-Age`` for browser preflight cache (24 hours).
DEFAULT_CORS_PREFLIGHT_MAX_AGE = 86400


def get_preflight_max_age() -> int:
    """Read ``CORS_PREFLIGHT_MAX_AGE`` from Django settings if present, else default."""
    from django.conf import settings as dj_settings

    return int(getattr(dj_settings, "CORS_PREFLIGHT_MAX_AGE", DEFAULT_CORS_PREFLIGHT_MAX_AGE))
