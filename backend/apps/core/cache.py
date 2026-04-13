"""
Safe Django cache access: never raise to callers; log and fall back.

Use for admin stats, system health, and any path that must survive Redis outages.
"""
import logging
import time

from django.core.cache import cache

logger = logging.getLogger(__name__)

# Throttle SystemHealthLog rows for repeated cache failures (same key bucket, 5 minutes).
_last_cache_health_log_at: dict[str, float] = {}


def _maybe_log_cache_backend_failure(kind: str, key: str, err: Exception) -> None:
    """Persist at most one health log per 5 minutes per (kind, key prefix)."""
    bucket = f"{kind}:{key[:120]}"
    now = time.monotonic()
    if now - _last_cache_health_log_at.get(bucket, 0) < 300:
        return
    _last_cache_health_log_at[bucket] = now
    try:
        from apps.admin.models import SystemHealthLog
        from apps.admin.system_health import append_health_log

        append_health_log(
            subsystem=SystemHealthLog.Subsystem.REDIS,
            status=SystemHealthLog.HealthStatus.DEGRADED,
            severity=SystemHealthLog.Severity.WARNING,
            module="cache",
            message=f"Cache {kind} failed; continuing without cache.",
            error_message=str(err)[:2000],
        )
    except Exception:
        pass


def safe_cache_get(key, default=None):
    """
    Return cache value or default if missing or if the cache backend errors.
    """
    try:
        v = cache.get(key, default)
        return v
    except Exception as e:
        logger.warning("Cache get failed for key=%s: %s", key, e, exc_info=False)
        _maybe_log_cache_backend_failure("get", key, e)
        return default


def safe_cache_get_with_ok(key, default=None):
    """
    Return (value, backend_ok).
    If the backend raises, returns (default, False).
    If the backend works but key is missing, returns (None or default, True) — same as Django get.
    """
    try:
        v = cache.get(key, default)
        return v, True
    except Exception as e:
        logger.warning("Cache get failed for key=%s: %s", key, e, exc_info=False)
        _maybe_log_cache_backend_failure("get", key, e)
        return default, False


def safe_cache_set(key, value, timeout):
    """Return True if set succeeded, False if the cache backend failed."""
    try:
        cache.set(key, value, timeout)
        return True
    except Exception as e:
        logger.warning("Cache set failed for key=%s: %s", key, e, exc_info=False)
        _maybe_log_cache_backend_failure("set", key, e)
        return False


def safe_cache_delete(key):
    try:
        cache.delete(key)
        return True
    except Exception as e:
        logger.warning("Cache delete failed for key=%s: %s", key, e, exc_info=False)
        _maybe_log_cache_backend_failure("delete", key, e)
        return False
