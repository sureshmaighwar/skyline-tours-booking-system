"""
System health status, logs, alerts (cache + DB). All builders must not raise to HTTP layer.
"""
from __future__ import annotations

import logging
import time
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import connection
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.db.models import Q

from apps.core.cache import safe_cache_get, safe_cache_set

from .models import SystemAlert, SystemHealthLog

logger = logging.getLogger(__name__)

SYSTEM_HEALTH_CACHE_PREFIX = "admin_system_health:"
SYSTEM_HEALTH_LOGS_KEY = SYSTEM_HEALTH_CACHE_PREFIX + "logs"
SYSTEM_HEALTH_ALERTS_KEY = SYSTEM_HEALTH_CACHE_PREFIX + "alerts"
SYSTEM_HEALTH_LAST_CHECK_KEY = SYSTEM_HEALTH_CACHE_PREFIX + "last_check"
MAX_LOGS = 500
MAX_ALERTS = 100


def _check_database():
    db_online = False
    db_latency_ms = None
    try:
        start = time.perf_counter()
        connection.ensure_connection()
        with connection.cursor() as c:
            c.execute("SELECT 1")
        elapsed_ms = (time.perf_counter() - start) * 1000
        # Wall-clock resolution can round to 0; floor at 1 ms for display clarity.
        db_latency_ms = max(1, int(round(elapsed_ms)))
        db_online = True
    except Exception as e:
        logger.warning("System health DB check failed: %s", e, exc_info=False)
    return db_online, db_latency_ms


def _check_cache_layer():
    """Application cache (Redis via django-redis, or LocMem); failures are non-fatal."""
    cache_online = False
    info_dict: dict[str, Any] = {
        "memory_used_mb": None,
        "connected_clients": None,
        "backend": None,
    }
    try:
        from django.core.cache import cache

        now = timezone.now()
        cache.set(SYSTEM_HEALTH_LAST_CHECK_KEY, now.isoformat(), 60)
        cache_online = True

        backend = (settings.CACHES.get("default") or {}).get("BACKEND", "")
        if "LocMemCache" in backend:
            info_dict["backend"] = "locmem"
            return cache_online, info_dict

        try:
            from django_redis import get_redis_connection

            conn = get_redis_connection("default")
            raw = conn.info()
            used = raw.get("used_memory")
            if used is not None:
                info_dict["memory_used_mb"] = round(float(used) / (1024 * 1024), 2)
            cc = raw.get("connected_clients")
            if cc is not None:
                info_dict["connected_clients"] = int(cc)
            info_dict["backend"] = "redis"
        except Exception as e:
            logger.debug("Redis INFO for system health failed: %s", e)
            info_dict["backend"] = "redis"
    except Exception as e:
        logger.warning("System health cache probe failed: %s", e, exc_info=False)
    return cache_online, info_dict


def _celery_broker_reachable() -> bool:
    """True if TCP/Redis PING to CELERY_BROKER_URL succeeds (worker may still be off)."""
    try:
        import redis
        from django.conf import settings as dj_settings

        url = (getattr(dj_settings, "CELERY_BROKER_URL", None) or "").strip()
        if not url:
            return False
        client = redis.from_url(url, socket_connect_timeout=2, socket_timeout=2)
        try:
            return bool(client.ping())
        finally:
            try:
                client.close()
            except Exception:
                pass
    except Exception as e:
        logger.debug("Celery broker ping failed: %s", e)
    return False


def _check_celery():
    """
    broker_reachable: Redis at CELERY_BROKER_URL answers PING.
    workers_online / online: from inspect ping (requires a running worker process).
    workers_responded_to_inspect: False if ping() returned None (no workers or timeout).
    """
    broker_reachable = _celery_broker_reachable()
    workers_online = 0
    online = False
    workers_responded_to_inspect = False
    try:
        from celery import current_app

        insp = current_app.control.inspect(timeout=2.0)
        if insp is not None:
            ping = insp.ping()
            if ping:
                workers_responded_to_inspect = True
                workers_online = len(ping) if isinstance(ping, dict) else 0
                online = workers_online > 0
    except Exception as e:
        logger.debug("Celery inspect skipped or failed: %s", e)

    # Backward compatible keys for older clients
    return {
        "broker_reachable": broker_reachable,
        "workers_online": workers_online,
        "workers_responded_to_inspect": workers_responded_to_inspect,
        "online": online,
        "inspect_available": workers_responded_to_inspect,
    }


def _email_payment_flags():
    email_configured = bool(
        getattr(settings, "EMAIL_HOST", None)
        or getattr(settings, "SENDGRID_API_KEY", None)
        or getattr(settings, "GMAIL_OAUTH_REFRESH_TOKEN", None)
    )
    payment_configured = bool(
        getattr(settings, "STRIPE_SECRET_KEY", None) or getattr(settings, "PAYMENT_GATEWAY_URL", None)
    )
    return email_configured, payment_configured


def build_system_health_payload() -> dict[str, Any]:
    """
    Always returns a complete dict suitable for the admin mobile client.
    Never raises.
    """
    now = timezone.now()
    overall = "healthy"
    try:
        db_online, db_latency_ms = _check_database()
        cache_online, cache_info = _check_cache_layer()
        celery_st = _check_celery()
        email_configured, payment_configured = _email_payment_flags()

        if not db_online:
            overall = "critical"
        elif not cache_online:
            overall = "degraded"
        elif celery_st.get("broker_reachable") is False:
            overall = "degraded"
        elif celery_st.get("broker_reachable") and not celery_st.get("online", False):
            overall = "degraded"
        if not email_configured or not payment_configured:
            if overall == "healthy":
                overall = "degraded"

        return {
            "status": overall,
            "last_check_at": now.isoformat(),
            "database": {
                "online": db_online,
                "latency_ms": db_latency_ms,
                "last_backup": None,
                "storage_used_mb": None,
            },
            "api": {
                "online": True,
                "response_time_avg_ms": db_latency_ms or 0,
                "requests_per_minute": None,
                "error_rate_percent": 0,
                "placeholder_metrics": True,
            },
            "redis": {
                "online": cache_online,
                "memory_used_mb": cache_info.get("memory_used_mb"),
                "connected_clients": cache_info.get("connected_clients"),
                "backend": cache_info.get("backend"),
            },
            "celery": celery_st,
            "door_locks": {
                "total": 0,
                "online": 0,
                "offline": 0,
                "battery_alerts": 0,
            },
            "email_service": {
                "configured": email_configured,
                "last_sent_at": None,
                "failed_24h": 0,
            },
            "payment_gateway": {
                "configured": payment_configured,
                "last_transaction_at": None,
                "failed_24h": 0,
            },
        }
    except Exception as e:
        logger.exception("build_system_health_payload failed: %s", e)
        return {
            "status": "critical",
            "last_check_at": now.isoformat(),
            "database": {"online": False, "latency_ms": None, "last_backup": None, "storage_used_mb": None},
            "api": {
                "online": False,
                "response_time_avg_ms": 0,
                "requests_per_minute": None,
                "error_rate_percent": 0,
                "placeholder_metrics": True,
            },
            "redis": {
                "online": False,
                "memory_used_mb": None,
                "connected_clients": None,
                "backend": None,
            },
            "celery": {
                "broker_reachable": False,
                "workers_online": 0,
                "workers_responded_to_inspect": False,
                "online": False,
                "inspect_available": False,
            },
            "door_locks": {"total": 0, "online": 0, "offline": 0, "battery_alerts": 0},
            "email_service": {"configured": False, "last_sent_at": None, "failed_24h": 0},
            "payment_gateway": {"configured": False, "last_transaction_at": None, "failed_24h": 0},
        }


def _log_row_from_model(row: SystemHealthLog) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "timestamp": row.created_at.isoformat(),
        "severity": row.severity,
        "module": row.module or row.subsystem,
        "message": row.message,
        "stack_trace": row.stack_trace or None,
        "user_id": row.user_id or None,
        "action_taken": row.action_taken or None,
    }


def _default_cache_logs():
    return [
        {
            "id": "1",
            "timestamp": timezone.now().isoformat(),
            "severity": "info",
            "module": "system",
            "message": "System health check initialized.",
            "stack_trace": None,
            "user_id": None,
            "action_taken": None,
        },
    ]


def _get_logs_from_cache_merged():
    logs = safe_cache_get(SYSTEM_HEALTH_LOGS_KEY)
    if logs is None:
        logs = _default_cache_logs()
        safe_cache_set(SYSTEM_HEALTH_LOGS_KEY, logs, 86400 * 2)
    if not isinstance(logs, list):
        return _default_cache_logs()
    return logs


def fetch_logs_combined(
    *,
    severity: str | None,
    module: str | None,
    search: str | None,
    date_from: str | None,
    date_to: str | None,
    page: int,
    page_size: int,
) -> tuple[list[dict], int]:
    """Use DB when any rows exist; otherwise cache-backed demo logs."""
    merged: list[dict] = []
    try:
        if SystemHealthLog.objects.exists():
            qs = SystemHealthLog.objects.all()
            if severity:
                qs = qs.filter(severity__iexact=severity)
            if module:
                qs = qs.filter(Q(module__iexact=module) | Q(subsystem__iexact=module))
            df = parse_datetime(date_from) if date_from else None
            dt = parse_datetime(date_to) if date_to else None
            if df:
                qs = qs.filter(created_at__gte=df)
            if dt:
                qs = qs.filter(created_at__lte=dt)
            if search:
                s = search.strip().lower()
                qs = qs.filter(Q(message__icontains=s) | Q(module__icontains=s) | Q(error_message__icontains=s))
            merged = [_log_row_from_model(r) for r in qs.order_by("-created_at")[:1000]]
        else:
            merged = list(_get_logs_from_cache_merged())
            if severity:
                merged = [l for l in merged if (l.get("severity") or "").lower() == severity.lower()]
            if module:
                merged = [l for l in merged if (l.get("module") or "").lower() == module.lower()]
            if search:
                s = search.strip().lower()
                merged = [
                    l
                    for l in merged
                    if s in (l.get("message") or "").lower() or s in (l.get("module") or "").lower()
                ]
            if date_from or date_to:
                df = parse_datetime(date_from) if date_from else None
                dt = parse_datetime(date_to) if date_to else None

                def in_range(row):
                    ts = row.get("timestamp")
                    if not ts:
                        return True
                    p = parse_datetime(str(ts))
                    if not p:
                        return True
                    if df and p < df:
                        return False
                    if dt and p > dt:
                        return False
                    return True

                merged = [l for l in merged if in_range(l)]
            merged.sort(key=lambda x: str(x.get("timestamp") or ""), reverse=True)
    except Exception as e:
        logger.warning("fetch_logs_combined failed, using cache: %s", e, exc_info=False)
        merged = list(_get_logs_from_cache_merged())

    total = len(merged)
    start = (page - 1) * page_size
    return merged[start : start + page_size], total



def _system_health_log_table_exists() -> bool:
    """False when table was never created (managed=False model; SQLite tests)."""
    from django.db import connection

    try:
        with connection.cursor() as cursor:
            names = connection.introspection.table_names(cursor)
        return SystemHealthLog._meta.db_table in names
    except Exception:
        return False


def append_health_log(
    *,
    subsystem: str = SystemHealthLog.Subsystem.GENERAL,
    status: str = SystemHealthLog.HealthStatus.HEALTHY,
    severity: str = SystemHealthLog.Severity.INFO,
    module: str = "",
    message: str,
    error_message: str = "",
    stack_trace: str = "",
    latency_ms: int | None = None,
    user_id: str = "",
    action_taken: str = "",
) -> None:
    """Persist one log row; never raises."""
    if not getattr(settings, "PERSIST_SYSTEM_HEALTH_LOG", True):
        return
    if not _system_health_log_table_exists():
        return
    try:
        SystemHealthLog.objects.create(
            subsystem=subsystem,
            status=status,
            severity=severity,
            module=module or "",
            message=message[:4000] if message else "",
            error_message=error_message[:2000] if error_message else "",
            stack_trace=stack_trace[:8000] if stack_trace else "",
            latency_ms=latency_ms,
            user_id=user_id or "",
            action_taken=action_taken or "",
        )
    except Exception as e:
        logger.warning("append_health_log failed: %s", e, exc_info=False)


def get_alerts_from_cache() -> list:
    alerts = safe_cache_get(SYSTEM_HEALTH_ALERTS_KEY)
    if alerts is None:
        alerts = [
            {
                "id": "1",
                "title": "System health check active",
                "severity": "info",
                "timestamp": timezone.now().isoformat(),
            },
        ]
        safe_cache_set(SYSTEM_HEALTH_ALERTS_KEY, alerts, 86400)
    if not isinstance(alerts, list):
        return []
    return alerts


def prune_stale_alerts(alerts: list) -> list:
    cutoff = timezone.now() - timedelta(hours=24)
    out = []
    for a in alerts:
        ts = a.get("timestamp")
        if not ts:
            out.append(a)
            continue
        p = parse_datetime(str(ts))
        if p and p < cutoff:
            continue
        out.append(a)
    return out[:MAX_ALERTS]


def derive_alerts_from_status(status: dict) -> list:
    alerts = []
    ts = status.get("last_check_at") or timezone.now().isoformat()
    db = status.get("database") or {}
    if not db.get("online"):
        alerts.append(
            {
                "id": "syshealth-database",
                "title": "Database connection check failed",
                "severity": "critical",
                "timestamp": ts,
                "derived": True,
            }
        )
    redis_st = status.get("redis") or {}
    if not redis_st.get("online"):
        alerts.append(
            {
                "id": "syshealth-redis",
                "title": "Redis / application cache is unreachable",
                "severity": "error",
                "timestamp": ts,
                "derived": True,
            }
        )
    celery_st = status.get("celery") or {}
    if celery_st.get("broker_reachable") is False:
        alerts.append(
            {
                "id": "syshealth-celery-broker",
                "title": "Celery broker (Redis) unreachable — check Redis and CELERY_BROKER_URL",
                "severity": "error",
                "timestamp": ts,
                "derived": True,
            }
        )
    elif celery_st.get("broker_reachable") and not celery_st.get("online", False):
        alerts.append(
            {
                "id": "syshealth-celery",
                "title": "No Celery workers running — start: celery -A config worker -l info (Windows: add -P solo)",
                "severity": "warning",
                "timestamp": ts,
                "derived": True,
            }
        )
    locks = status.get("door_locks") or {}
    total = int(locks.get("total") or 0)
    offline = int(locks.get("offline") or 0)
    battery = int(locks.get("battery_alerts") or 0)
    if total > 0 and offline > 0:
        alerts.append(
            {
                "id": "syshealth-door-locks-offline",
                "title": f"{offline} door lock(s) offline ({total} total)",
                "severity": "warning",
                "timestamp": ts,
                "derived": True,
            }
        )
    if total > 0 and battery > 0:
        alerts.append(
            {
                "id": "syshealth-door-locks-battery",
                "title": f"{battery} door lock low-battery alert(s)",
                "severity": "warning",
                "timestamp": ts,
                "derived": True,
            }
        )
    return alerts


def alerts_from_db_models() -> list[dict[str, Any]]:
    """Non-resolved SystemAlert rows as API dicts (stable ids for acknowledge/resolve)."""
    out: list[dict[str, Any]] = []
    try:
        now = timezone.now()
        qs = SystemAlert.objects.filter(resolved=False).order_by("-created_at")[:100]
        for a in qs:
            if a.auto_expires_at and a.auto_expires_at < now:
                continue
            out.append(
                {
                    "id": str(a.id),
                    "title": a.title,
                    "severity": a.severity,
                    "timestamp": a.created_at.isoformat(),
                    "detail": a.detail or "",
                    "subsystem": a.subsystem,
                    "acknowledged": a.acknowledged,
                    "acknowledged_at": a.acknowledged_at.isoformat() if a.acknowledged_at else None,
                    "source": "database",
                }
            )
    except Exception as e:
        logger.warning("alerts_from_db_models failed: %s", e, exc_info=False)
    return out


def merge_system_health_alerts(status: dict, cached_alerts: list, db_alerts: list | None = None) -> list:
    cached_alerts = prune_stale_alerts(cached_alerts)
    derived = derive_alerts_from_status(status)
    derived_ids = {str(a["id"]) for a in derived}
    rest = [a for a in cached_alerts if str(a.get("id")) not in derived_ids]
    db_alerts = db_alerts or []
    return derived + db_alerts + rest


def set_alerts_cache(alerts: list) -> None:
    safe_cache_set(SYSTEM_HEALTH_ALERTS_KEY, alerts[:MAX_ALERTS], 86400)


def set_logs_cache(logs: list) -> None:
    safe_cache_set(SYSTEM_HEALTH_LOGS_KEY, logs[:MAX_LOGS], 86400 * 2)
