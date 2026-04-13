"""
Run system health probes and append rows to SystemHealthLog.

Schedule with Celery Beat e.g. every 5 minutes:
    crontab(minute='*/5', hour='*', day_of_week='*', day_of_month='*', month_of_year='*')

Or cron:  python manage.py health_check
"""
from django.core.management.base import BaseCommand

from apps.admin import system_health as sh
from apps.admin.models import SystemHealthLog


class Command(BaseCommand):
    help = "Record a system health snapshot to SystemHealthLog (DB + safe cache)."

    def handle(self, *args, **options):
        payload = sh.build_system_health_payload()
        overall = payload.get("status", "unknown")
        db = payload.get("database") or {}
        redis = payload.get("redis") or {}
        celery = payload.get("celery") or {}

        sev = SystemHealthLog.Severity.INFO
        st = SystemHealthLog.HealthStatus.HEALTHY
        if overall == "critical":
            sev = SystemHealthLog.Severity.CRITICAL
            st = SystemHealthLog.HealthStatus.OFFLINE
        elif overall == "degraded":
            sev = SystemHealthLog.Severity.WARNING
            st = SystemHealthLog.HealthStatus.DEGRADED

        parts = [
            f"status={overall}",
            f"db_online={db.get('online')}",
            f"redis_online={redis.get('online')}",
            f"celery_broker={celery.get('broker_reachable')}",
            f"celery_workers={celery.get('workers_online', 0)}",
        ]
        sh.append_health_log(
            subsystem=SystemHealthLog.Subsystem.GENERAL,
            status=st,
            severity=sev,
            module="health_check",
            message="Scheduled health check: " + ", ".join(parts),
            latency_ms=db.get("latency_ms"),
        )
        self.stdout.write(self.style.SUCCESS(f"Health check logged ({overall})."))
