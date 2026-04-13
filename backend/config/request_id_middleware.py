"""Backward-compatible import — implementation in ``apps.core.middleware.request_logging``."""
from apps.core.middleware.request_logging import RequestIDMiddleware

__all__ = ["RequestIDMiddleware"]
