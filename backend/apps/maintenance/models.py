"""
Maintenance app models - MaintenanceSchedule.
"""
import uuid
from django.db import models
from django.conf import settings


class MaintenanceType(models.TextChoices):
    CLEANING = "cleaning", "Cleaning"
    REPAIR = "repair", "Repair"
    INSPECTION = "inspection", "Inspection"
    DEEP_CLEAN = "deep_clean", "Deep Clean"


class MaintenanceStatus(models.TextChoices):
    SCHEDULED = "scheduled", "Scheduled"
    IN_PROGRESS = "in_progress", "In Progress"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class MaintenanceSchedule(models.Model):
    id = models.BigAutoField(primary_key=True)
    uuid = models.UUIDField(unique=True, default=uuid.uuid4, editable=False, db_index=True)
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="maintenance_schedules",
    )
    scheduled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="scheduled_maintenance",
        null=True,
    )
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    maintenance_type = models.CharField(
        max_length=20,
        choices=MaintenanceType.choices,
    )
    status = models.CharField(
        max_length=20,
        choices=MaintenanceStatus.choices,
        default=MaintenanceStatus.SCHEDULED,
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "maintenance_maintenanceschedule"
        ordering = ["start_datetime"]

    def __str__(self):
        return f"{self.room.room_number} - {self.get_maintenance_type_display()} ({self.status})"
