"""
DRF authentication helpers. Optional JWT: bad/expired Bearer must not block AllowAny views.
"""
from __future__ import annotations

from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError


class OptionalJWTAuthentication(JWTAuthentication):
    """
    Like JWTAuthentication, but invalid or expired Bearer tokens are ignored (anonymous request).
    Use on viewsets that are mostly AllowAny so a stale app token does not yield 401 on GET.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            return None
        try:
            return super().authenticate(request)
        except (InvalidToken, TokenError, AuthenticationFailed):
            return None
