"""
Persist lightweight API mutation audit metadata via ``django.contrib.admin.models.LogEntry``
(``django_admin_log``). Never stores passwords, tokens, or raw request bodies.

Each row records ``request_id`` inside ``change_message`` JSON for cross-service tracing.
"""
from __future__ import annotations

import json
import logging

from django.contrib.admin.models import ADDITION, CHANGE, DELETION, LogEntry
from django.contrib.contenttypes.models import ContentType

logger = logging.getLogger("security")

_SENSITIVE_PREFIXES = (
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/password",
    "/api/auth/token",
)


def _safe_path(path: str, max_len: int = 200) -> str:
    p = (path or "")[:max_len]
    lower = p.lower()
    if "password" in lower or "token" in lower or "secret" in lower:
        return p.split("?")[0]
    return p


def try_log_api_audit(request, response) -> None:
    """
    On successful mutating API calls, create a ``LogEntry`` for authenticated users.
    Anonymous mutations are logged only at INFO (no DB row — no FK user).
    """
    if response.status_code < 200 or response.status_code >= 300:
        return
    method = getattr(request, "method", "") or ""
    if method not in ("POST", "PUT", "PATCH", "DELETE"):
        return
    path = getattr(request, "path", "") or ""
    if not path.startswith("/api/"):
        return
    for prefix in _SENSITIVE_PREFIXES:
        if path.startswith(prefix):
            return

    request_id = getattr(request, "request_id", "") or ""
    payload = {
        "request_id": request_id,
        "method": method,
        "path": _safe_path(path),
        "status": response.status_code,
    }
    change_message = json.dumps(payload, separators=(",", ":"))[:2000]

    user = getattr(request, "user", None)
    uid = None
    if user and getattr(user, "is_authenticated", False):
        uid = user.pk

    try:
        from apps.accounts.models import User

        ct = ContentType.objects.get_for_model(User)
        flag = DELETION if method == "DELETE" else ADDITION if method == "POST" else CHANGE
        object_repr = f"API {method} {_safe_path(path)}"
        if uid is not None:
            LogEntry.objects.create(
                user_id=uid,
                content_type_id=ct.pk,
                object_id=str(uid),
                object_repr=object_repr[:200],
                action_flag=flag,
                change_message=change_message,
            )
        else:
            logger.info(
                "audit_anon request_id=%s method=%s path=%s",
                request_id,
                method,
                _safe_path(path),
            )
    except Exception as exc:
        logger.debug("audit_log skipped: %s", exc, exc_info=False)
