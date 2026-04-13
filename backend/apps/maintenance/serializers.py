"""
Maintenance API serializers — public.maintenance_schedule (FinalDB).
"""
from rest_framework import serializers

from .models import MaintenanceSchedule


class MaintenanceScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = MaintenanceSchedule
        fields = [
            "id",
            "room_id",
            "scheduled_by_id",
            "start_datetime",
            "end_datetime",
            "maintenance_type",
            "status",
            "notes",
        ]
        read_only_fields = fields


class MaintenanceScheduleCreateUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MaintenanceSchedule
        fields = [
            "room_id",
            "start_datetime",
            "end_datetime",
            "maintenance_type",
            "status",
            "notes",
        ]

    def validate(self, attrs):
        start = attrs.get("start_datetime") or getattr(self.instance, "start_datetime", None)
        end = attrs.get("end_datetime") or getattr(self.instance, "end_datetime", None)
        if start and end and end <= start:
            raise serializers.ValidationError({"end_datetime": "Must be after start_datetime."})
        return attrs
