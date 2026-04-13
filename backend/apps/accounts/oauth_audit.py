"""
Persist OAuth attempt audit rows (security monitoring). Failures must not block login.
"""
import logging
from ipaddress import AddressValueError, ip_address

logger = logging.getLogger(__name__)


def _parse_client_ip(raw: str):
    if not raw:
        return None
    s = raw.strip()
    if not s:
        return None
    try:
        return str(ip_address(s))
    except (AddressValueError, ValueError):
        return None


def log_oauth_attempt(
    provider: str,
    request,
    *,
    user=None,
    success: bool = False,
    error_message: str | None = None,
) -> None:
    try:
        from .models import OAuthLoginLog

        from .throttling import oauth_client_ip

        ip_raw = oauth_client_ip(request)
        ip_val = _parse_client_ip(ip_raw)
        ua = (request.META.get("HTTP_USER_AGENT") or "")[:4000]
        err = (error_message or "")[:2000] if error_message else None
        OAuthLoginLog.objects.create(
            provider=provider,
            user=user if (user and getattr(user, "pk", None)) else None,
            ip_address=ip_val,
            user_agent=ua or None,
            success=success,
            error_message=err,
        )
    except Exception:
        logger.exception("OAuth audit log failed (provider=%s)", provider)
