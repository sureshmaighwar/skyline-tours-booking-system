from django.contrib import admin
from .models import DoorLock, AccessLog


@admin.register(DoorLock)
class DoorLockAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "lock_serial_number",
        "room",
        "status",
        "battery_level",
        "last_accessed",
    )
    list_filter = ("status", "room__floor_number")
    search_fields = ("lock_serial_number", "room__room_number")
    raw_id_fields = ("room",)


@admin.register(AccessLog)
class AccessLogAdmin(admin.ModelAdmin):
    list_display = ("id", "lock", "user", "access_method", "access_time", "success", "error_message")
    list_filter = ("success", "access_method", "access_time")
    search_fields = ("lock__room__room_number", "error_message")
    raw_id_fields = ("lock", "user")
