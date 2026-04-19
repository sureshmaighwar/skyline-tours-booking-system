"""
Door locks app models — public.door_lock, public.access_log (FinalDB.sql).
"""
from django.conf import settings
from django.db import models


class LockStatus(models.TextChoices):
    """Values for public.door_lock.status (VARCHAR(20), default 'active')."""

    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    ERROR = "error", "Error"


class AccessMethod(models.TextChoices):
    """Conventional strings for public.access_log.access_method."""

    REMOTE = "remote", "Remote"
    CARD = "card", "Card"
    CODE = "code", "Code"


class DoorLock(models.Model):
    """public.door_lock — one lock per room (room_id UNIQUE)."""

    id = models.AutoField(primary_key=True)
    room = models.OneToOneField(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="door_lock",
        db_column="room_id",
    )
    lock_serial_number = models.CharField(max_length=100, unique=True, null=True, blank=True)
    card_id = models.CharField(max_length=255, blank=True)
    access_code = models.CharField(max_length=50, blank=True)
    last_accessed = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        default=LockStatus.ACTIVE,
        choices=LockStatus.choices,
    )
    battery_level = models.IntegerField(null=True, blank=True)
    firmware_version = models.CharField(max_length=50, blank=True)
    # Filled by CardLock MDB poll (see cardlock_mdb_poll) when columns exist (migration 0003).
    card_holder = models.CharField(max_length=255, blank=True, default="")
    mdb_card_status = models.CharField(max_length=100, blank=True, default="")
    room_status_mdb = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        managed = False
        db_table = "door_lock"
        indexes = [
            models.Index(fields=["room_id"], name="idx_door_lock_room"),
        ]

    def __str__(self):
        return f"Lock {self.lock_serial_number or self.pk}"


class AccessLog(models.Model):
    """public.access_log"""

    id = models.AutoField(primary_key=True)
    lock = models.ForeignKey(
        DoorLock,
        on_delete=models.CASCADE,
        related_name="access_logs",
        db_column="lock_id",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="lock_access_logs",
        db_column="user_id",
    )
    access_time = models.DateTimeField(auto_now_add=True)
    access_method = models.CharField(max_length=50, blank=True)
    success = models.BooleanField(null=True, blank=True)
    error_message = models.TextField(blank=True)

    class Meta:
        managed = False
        db_table = "access_log"
        ordering = ["-access_time"]
        indexes = [
            models.Index(fields=["lock_id"], name="idx_access_log_lock"),
            models.Index(fields=["user_id"], name="idx_access_log_user"),
        ]

    def __str__(self):
        method = (self.access_method or "").strip().upper()
        outcome = (
            "OK"
            if self.success is True
            else ("FAIL" if self.success is False else "")
        )
        parts = [f"Access {self.lock_id}"]
        if method:
            parts.append(method)
        if outcome:
            parts.append(outcome)
        parts.append(f"@ {self.access_time}")
        return " ".join(parts)


class CardLockInboundEvent(models.Model):
    """
    One row per event POSTed by the CardLock MDB sync agent (website_sync).
    Not part of FinalDB core schema; kept for ingestion pipeline.
    """

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    hotel_id = models.CharField(max_length=64, db_index=True)
    device_id = models.CharField(max_length=128, db_index=True)
    source = models.CharField(max_length=64, blank=True)
    source_table = models.CharField(max_length=64, db_index=True)
    source_key = models.CharField(max_length=255)
    event_type = models.CharField(max_length=64, db_index=True)
    event_time = models.DateTimeField(null=True, blank=True)
    data = models.JSONField(default=dict)
    remote_ip = models.CharField(max_length=45, blank=True)

    class Meta:
        managed = False
        db_table = "door_locks_cardlockinboundevent"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.source_table} {self.event_type} @ {self.created_at}"
