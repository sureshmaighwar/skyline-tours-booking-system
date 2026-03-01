"""
Door locks app models - DoorLock (AES-256 encrypted card/code), AccessLog.
"""
import uuid
from django.db import models
from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator

from .encryption import encrypt, decrypt


class LockStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    ERROR = "error", "Error"


class DoorLock(models.Model):
    """
    Door lock with UUID for API, room OneToOne, lock_serial_number,
    encrypted card_id and access_code, status, battery_level, firmware.
    """
    id = models.BigAutoField(primary_key=True)
    uuid = models.UUIDField(unique=True, default=uuid.uuid4, editable=False, db_index=True)
    room = models.OneToOneField(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="door_lock",
        null=True,
        blank=True,
    )
    lock_serial_number = models.CharField(max_length=64, unique=True, db_index=True)
    card_id_encrypted = models.TextField(blank=True)  # AES-256 encrypted
    access_code_encrypted = models.TextField(blank=True)  # AES-256 encrypted
    last_accessed = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=LockStatus.choices,
        default=LockStatus.ACTIVE,
    )
    battery_level = models.IntegerField(
        default=100,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        null=True,
        blank=True,
    )
    firmware_version = models.CharField(max_length=32, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    # Legacy
    device_id = models.CharField(max_length=255, blank=True, db_index=True)
    is_locked = models.BooleanField(default=True)
    last_sync = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "door_locks_doorlock"

    def __str__(self):
        return f"Lock {self.lock_serial_number}"

    @property
    def card_id(self):
        return decrypt(self.card_id_encrypted) if self.card_id_encrypted else ""

    @card_id.setter
    def card_id(self, value):
        self.card_id_encrypted = encrypt(value) if value else ""

    @property
    def access_code(self):
        return decrypt(self.access_code_encrypted) if self.access_code_encrypted else ""

    @access_code.setter
    def access_code(self, value):
        self.access_code_encrypted = encrypt(value) if value else ""


class AccessMethod(models.TextChoices):
    CARD = "card", "Card"
    CODE = "code", "Code"
    REMOTE = "remote", "Remote"
    MANUAL = "manual", "Manual"


class AccessLog(models.Model):
    """Audit trail for lock access."""
    lock = models.ForeignKey(
        DoorLock,
        on_delete=models.CASCADE,
        related_name="access_logs",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="lock_access_logs",
    )
    access_method = models.CharField(max_length=20, choices=AccessMethod.choices)
    access_time = models.DateTimeField(auto_now_add=True)
    success = models.BooleanField(default=False)
    error_message = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        db_table = "door_locks_accesslog"
        ordering = ["-access_time"]

    def __str__(self):
        return f"{self.lock_id} {self.access_method} {'OK' if self.success else 'FAIL'}"
