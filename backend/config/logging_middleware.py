"""
Request and security logging middleware.
"""
import logging
import time
from django.utils.deprecation import MiddlewareMixin
from django.conf import settings

request_logger = logging.getLogger("request")
security_logger = logging.getLogger("security")


class RequestLoggingMiddleware(MiddlewareMixin):
    """Log API requests: method, path, status, duration, user, request_id."""

    def process_request(self, request):
        request._log_start = time.monotonic()
        return None

    def process_response(self, request, response):
        if not getattr(request, "_log_start", None):
            return response
        path = request.path
        if path.startswith(("/static/", "/media/", "/favicon")) and not getattr(settings, "DEBUG", False):
            return response
        duration_ms = (time.monotonic() - request._log_start) * 1000
        user = getattr(request, "user", None)
        user_id = getattr(user, "pk", None) if user and getattr(user, "is_authenticated", False) else None
        request_id = getattr(request, "request_id", "")
        request_logger.info(
            "request %s %s %s %.2fms user=%s request_id=%s",
            request.method,
            path,
            response.status_code,
            duration_ms,
            user_id,
            request_id,
        )
        return response


class FailedLoginLoggingMiddleware(MiddlewareMixin):
    """Log 401 on login endpoint as failed login."""

    def process_response(self, request, response):
        if response.status_code != 401:
            return response
        path = request.path.rstrip("/")
        if path.endswith("/api/auth/login") or path.endswith("/login"):
            email = "(unknown)"
            if hasattr(request, "data") and request.data:
                email = request.data.get("email", email)
            elif request.POST:
                email = request.POST.get("email", email)
            security_logger.warning("failed_login path=%s email=%s", request.path, email)
        return response
