"""Backward-compatible imports — implementation in ``apps.core.middleware.request_logging``."""
from apps.core.middleware.request_logging import FailedLoginLoggingMiddleware, RequestLoggingMiddleware

__all__ = ["FailedLoginLoggingMiddleware", "RequestLoggingMiddleware"]
