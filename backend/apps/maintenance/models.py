"""
Maintenance app models — public.maintenance_schedule (FinalDB.sql).
"""
from django.db import models
from django.conf import settings


class MaintenanceStatus(models.TextChoices):
    SCHEDULED = "scheduled", "Scheduled"
    IN_PROGRESS = "in_progress", "In Progress"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class MaintenanceType(models.TextChoices):
    ROUTINE = "routine", "Routine"
    REPAIR = "repair", "Repair"
    DEEP_CLEAN = "deep_clean", "Deep Clean"
    INSPECTION = "inspection", "Inspection"


class MaintenanceSchedule(models.Model):
    """public.maintenance_schedule — scheduled_by_id → users(id)."""

    id = models.AutoField(primary_key=True)
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="maintenance_schedules",
        db_column="room_id",
    )
    scheduled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.DO_NOTHING,
        null=True,
        blank=True,
        related_name="scheduled_maintenance",
        db_column="scheduled_by_id",
    )
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    maintenance_type = models.CharField(max_length=50, blank=True)
    status = models.CharField(max_length=20, default="scheduled")
    notes = models.TextField(blank=True)

    class Meta:
        managed = False
        db_table = "maintenance_schedule"
        ordering = ["start_datetime"]
        indexes = [
            models.Index(fields=["room_id"], name="idx_maintenance_schedule_room"),
        ]

    def __str__(self):
        return f"{self.room_id} {self.start_datetime} ({self.status})"
