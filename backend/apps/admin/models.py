"""
Admin dashboard models (separate from django.contrib.admin).
"""
import uuid

from django.db import models


class SystemHealthLog(models.Model):
    """
    Persisted health / error log lines for the monitoring UI.
    Older rows can be pruned via management command or Celery task.
    """

    class Subsystem(models.TextChoices):
        DB = "db", "Database"
        REDIS = "redis", "Redis"
        CELERY = "celery", "Celery"
        EMAIL = "email", "Email"
        PAYMENT = "payment", "Payment"
        API = "api", "API"
        AUTH = "auth", "Auth"
        ROOMS = "rooms", "Rooms"
        BOOKINGS = "bookings", "Bookings"
        GENERAL = "general", "General"

    class HealthStatus(models.TextChoices):
        HEALTHY = "healthy", "Healthy"
        DEGRADED = "degraded", "Degraded"
        OFFLINE = "offline", "Offline"

    class Severity(models.TextChoices):
        INFO = "info", "Info"
        WARNING = "warning", "Warning"
        ERROR = "error", "Error"
        CRITICAL = "critical", "Critical"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    subsystem = models.CharField(max_length=32, choices=Subsystem.choices, default=Subsystem.GENERAL, db_index=True)
    status = models.CharField(max_length=16, choices=HealthStatus.choices, default=HealthStatus.HEALTHY)
    latency_ms = models.PositiveIntegerField(null=True, blank=True)
    severity = models.CharField(max_length=16, choices=Severity.choices, default=Severity.INFO, db_index=True)
    module = models.CharField(max_length=64, blank=True, db_index=True)
    message = models.TextField()
    error_message = models.TextField(blank=True)
    stack_trace = models.TextField(blank=True)
    user_id = models.CharField(max_length=64, blank=True)
    action_taken = models.CharField(max_length=255, blank=True)

    class Meta:
        managed = False
        db_table = "admin_system_health_log"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["-created_at", "severity"]),
            models.Index(fields=["subsystem", "-created_at"]),
        ]

    def __str__(self):
        return f"{self.severity} {self.subsystem} {self.created_at}"


class SystemAlert(models.Model):
    """Persisted alert for the monitoring UI (recurring errors, ops)."""

    class Severity(models.TextChoices):
        INFO = "info", "Info"
        WARNING = "warning", "Warning"
        ERROR = "error", "Error"
        CRITICAL = "critical", "Critical"

    class Subsystem(models.TextChoices):
        API = "api", "API"
        AUTH = "auth", "Auth"
        REDIS = "redis", "Redis"
        DB = "db", "Database"
        GENERAL = "general", "General"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    title = models.CharField(max_length=255)
    detail = models.TextField(blank=True)
    severity = models.CharField(max_length=16, choices=Severity.choices, default=Severity.ERROR, db_index=True)
    subsystem = models.CharField(max_length=32, choices=Subsystem.choices, default=Subsystem.GENERAL, db_index=True)
    dedupe_key = models.CharField(max_length=128, unique=True, db_index=True)
    acknowledged = models.BooleanField(default=False)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    resolved = models.BooleanField(default=False, db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    auto_expires_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        managed = False
        db_table = "admin_system_alert"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["severity", "resolved"]),
            models.Index(fields=["created_at"]),
        ]

    def save(self, *args, **kwargs):
        from datetime import timedelta

        from django.utils import timezone as dj_tz

        if not self.auto_expires_at:
            self.auto_expires_at = dj_tz.now() + timedelta(hours=24)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title
