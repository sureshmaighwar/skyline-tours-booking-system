"""
Maintenance API serializers.
"""
from rest_framework import serializers
from .models import MaintenanceSchedule, MaintenanceType, MaintenanceStatus


class MaintenanceScheduleSerializer(serializers.ModelSerializer):
    room_number = serializers.CharField(source="room.room_number", read_only=True)
    scheduled_by_email = serializers.EmailField(source="scheduled_by.email", read_only=True, allow_null=True)

    class Meta:
        model = MaintenanceSchedule
        fields = [
            "uuid",
            "room",
            "room_number",
            "scheduled_by",
            "scheduled_by_email",
            "start_datetime",
            "end_datetime",
            "maintenance_type",
            "status",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["uuid", "created_at", "updated_at"]


class MaintenanceScheduleCreateUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MaintenanceSchedule
        fields = [
            "room",
            "start_datetime",
            "end_datetime",
            "maintenance_type",
            "status",
            "notes",
        ]
