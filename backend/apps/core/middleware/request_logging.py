"""
Request ID propagation, structured API request logging, slow-request ``SystemHealthLog`` rows,
and hooks for audit logging. Does **not** log bodies, tokens, passwords, or cookies.
"""
from __future__ import annotations

import logging
import time

from django.conf import settings
from django.utils.deprecation import MiddlewareMixin

from apps.core.audit_logging import try_log_api_audit

request_logger = logging.getLogger("request")
security_logger = logging.getLogger("security")

_SLOW_MS = 1000.0


class RequestIDMiddleware(MiddlewareMixin):
    """Use ``X-Request-ID`` from the client or generate a UUID; echo on every response."""

    def process_request(self, request):
        import uuid

        rid = request.META.get("HTTP_X_REQUEST_ID")
        if rid and len(rid) <= 128:
            request.request_id = rid.strip()
        else:
            request.request_id = str(uuid.uuid4())
        return None

    def process_response(self, request, response):
        if hasattr(request, "request_id"):
            response["X-Request-ID"] = request.request_id
        return response


class RequestLoggingMiddleware(MiddlewareMixin):
    """
    Records ``request_id``, ``user_id``, HTTP method, path (endpoint), status, latency (ms).
    Requests slower than ``_SLOW_MS`` to ``/api/`` are written to ``SystemHealthLog`` (best-effort).
    Successful mutating API calls trigger ``try_log_api_audit`` (``django_admin_log`` / LogEntry).
    """

    def process_request(self, request):
        request._log_start = time.monotonic()
        return None

    def process_response(self, request, response):
        if not getattr(request, "_log_start", None):
            return response
        path = request.path or ""
        if path.startswith(("/static/", "/media/", "/favicon")) and not getattr(settings, "DEBUG", False):
            return response

        duration_ms = (time.monotonic() - request._log_start) * 1000
        user = getattr(request, "user", None)
        user_id = getattr(user, "pk", None) if user and getattr(user, "is_authenticated", False) else None
        request_id = getattr(request, "request_id", "") or ""

        endpoint = path[:500]
        request_logger.info(
            "request request_id=%s user_id=%s endpoint=%s method=%s status_code=%s latency_ms=%.2f",
            request_id,
            user_id,
            endpoint,
            request.method,
            response.status_code,
            duration_ms,
        )

        try_log_api_audit(request, response)

        if duration_ms >= _SLOW_MS and path.startswith("/api/"):
            try:
                from apps.admin.models import SystemHealthLog
                from apps.admin.system_health import append_health_log

                sev = SystemHealthLog.Severity.ERROR if duration_ms >= 5000 else SystemHealthLog.Severity.WARNING
                st = SystemHealthLog.HealthStatus.OFFLINE if duration_ms >= 5000 else SystemHealthLog.HealthStatus.DEGRADED
                append_health_log(
                    subsystem=SystemHealthLog.Subsystem.API,
                    status=st,
                    severity=sev,
                    module="slow_request",
                    message=f"Slow request {request.method} {endpoint}",
                    error_message=f"{int(duration_ms)} ms status={response.status_code}",
                    latency_ms=int(min(duration_ms, 2_147_483_647)),
                    user_id=str(user_id) if user_id is not None else "",
                )
            except Exception:
                pass

        return response


class FailedLoginLoggingMiddleware(MiddlewareMixin):
    """Record failed auth attempts on login routes (no password values)."""

    def process_response(self, request, response):
        if response.status_code != 401:
            return response
        path = request.path.rstrip("/")
        if path.endswith("/api/auth/login") or path.endswith("/login"):
            security_logger.warning(
                "failed_login endpoint=%s request_id=%s",
                request.path[:500],
                getattr(request, "request_id", ""),
            )
        return response
