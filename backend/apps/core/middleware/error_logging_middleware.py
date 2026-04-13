"""
Log unhandled exceptions to SystemHealthLog (never raises).
"""
import logging
import traceback

from django.utils.deprecation import MiddlewareMixin

logger = logging.getLogger(__name__)


class ErrorLoggingMiddleware(MiddlewareMixin):
    """Persist API exceptions for the admin monitoring UI."""

    def process_exception(self, request, exception):
        try:
            from apps.admin.models import SystemHealthLog
            from apps.admin.system_health import append_health_log

            path = getattr(request, "path", "") or ""
            if path.startswith("/static/") or path.startswith("/media/"):
                return None
            uid = ""
            user = getattr(request, "user", None)
            if user and getattr(user, "is_authenticated", False):
                uid = str(getattr(user, "pk", ""))
            append_health_log(
                subsystem=SystemHealthLog.Subsystem.API,
                status=SystemHealthLog.HealthStatus.DEGRADED,
                severity=SystemHealthLog.Severity.ERROR,
                module=path[:64],
                message=f"Unhandled exception: {exception.__class__.__name__}",
                error_message=str(exception)[:2000],
                stack_trace=traceback.format_exc()[:8000],
                user_id=uid,
            )
        except Exception as e:
            logger.debug("ErrorLoggingMiddleware failed: %s", e, exc_info=False)
        return None
