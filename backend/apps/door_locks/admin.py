from django.contrib import admin
from .models import DoorLock, AccessLog


@admin.register(DoorLock)
class DoorLockAdmin(admin.ModelAdmin):
    list_display = ("lock_serial_number", "room", "status", "battery_level", "is_locked", "last_accessed")
    list_filter = ("status",)
    search_fields = ("lock_serial_number", "device_id")
    raw_id_fields = ("room",)
    readonly_fields = ("uuid", "created_at", "updated_at")


@admin.register(AccessLog)
class AccessLogAdmin(admin.ModelAdmin):
    list_display = ("lock", "user", "access_method", "access_time", "success", "ip_address")
    list_filter = ("access_method", "success")
    raw_id_fields = ("lock", "user")
