from django.contrib import admin
from .models import MaintenanceSchedule


@admin.register(MaintenanceSchedule)
class MaintenanceScheduleAdmin(admin.ModelAdmin):
    list_display = ("room", "maintenance_type", "status", "start_datetime", "end_datetime", "scheduled_by")
    list_filter = ("status", "maintenance_type")
    search_fields = ("room__room_number", "notes")
    readonly_fields = ("uuid", "created_at", "updated_at")
