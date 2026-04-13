"""
JWT access-token validation for API requests; attaches the authenticated user to ``request.user``.

- Uses ``rest_framework_simplejwt.authentication.JWTAuthentication`` (same as DRF views).
- **Refresh tokens** are exchanged only via SimpleJWT views (e.g. ``POST /api/auth/token/refresh/``);
  this middleware validates **access** tokens only.
- **Guests**: no ``Authorization: Bearer`` header → Django ``AnonymousUser``; public room browsing
  and other ``AllowAny`` routes work without login.
- Invalid, expired, or malformed tokens are ignored (request stays anonymous) so read-only public
  endpoints are not blocked; views that require auth still return 401 from DRF.
- Integrations that use non-JWT Bearer secrets must stay in ``_SKIP_PREFIXES``.
"""
from __future__ import annotations

import logging

from django.utils.deprecation import MiddlewareMixin

logger = logging.getLogger("security")

# Paths where Bearer is not our JWT (integration keys, etc.)
_SKIP_PREFIXES = (
    "/api/integrations/cardlock/",
)


class JWTAuthenticationMiddleware(MiddlewareMixin):
    """
    For ``/api/`` requests, validate ``Authorization: Bearer <access>`` and set ``request.user``
    and ``request.auth`` when valid.

    Sets ``request.jwt_authenticated = True`` when a JWT successfully authenticates the user.
    """

    def process_request(self, request):
        request.jwt_authenticated = False
        path = request.path or ""
        if not path.startswith("/api/"):
            return None
        for prefix in _SKIP_PREFIXES:
            if path.startswith(prefix):
                return None

        auth_header = request.META.get("HTTP_AUTHORIZATION")
        if not auth_header or not auth_header.startswith("Bearer "):
            return None

        token = auth_header[7:].strip()
        if not token:
            return None

        try:
            from rest_framework_simplejwt.authentication import JWTAuthentication
            from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
            from rest_framework.request import Request

            drf_request = Request(request)
            auth = JWTAuthentication()
            result = auth.authenticate(drf_request)
            if result:
                user, validated = result
                request.user = user
                request.auth = validated
                request.jwt_authenticated = True
        except (InvalidToken, TokenError):
            # Do not log token contents; safe for public endpoints that omit auth.
            logger.debug("jwt_middleware_invalid_token")
        except Exception:
            logger.debug("jwt_middleware_auth_failed")

        return None
