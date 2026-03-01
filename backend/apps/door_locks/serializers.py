"""
DRF serializers for door_locks app.
"""
from rest_framework import serializers
from .models import DoorLock, AccessLog, AccessMethod, LockStatus


class DoorLockSerializer(serializers.ModelSerializer):
    """Lock list/detail: status, battery_level, last_accessed, room_id (uuid). No encrypted fields."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    room_id = serializers.UUIDField(source="room.uuid", read_only=True, allow_null=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = DoorLock
        fields = [
            "id",
            "room_id",
            "lock_serial_number",
            "status",
            "status_display",
            "battery_level",
            "firmware_version",
            "last_accessed",
            "is_locked",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class LockCommandSerializer(serializers.Serializer):
    """Body for lock/unlock: action."""
    action = serializers.ChoiceField(choices=["lock", "unlock"])


class CardRegistrationSerializer(serializers.Serializer):
    """Body for registering a card."""
    card_id = serializers.CharField(max_length=255, allow_blank=False)


class AccessLogSerializer(serializers.ModelSerializer):
    """Access log: access_time, access_method, success, user (id)."""
    user_id = serializers.SerializerMethodField()
    access_method_display = serializers.CharField(source="get_access_method_display", read_only=True)

    class Meta:
        model = AccessLog
        fields = [
            "id",
            "lock",
            "user_id",
            "access_method",
            "access_method_display",
            "access_time",
            "success",
            "error_message",
            "ip_address",
        ]
        read_only_fields = fields

    def get_user_id(self, obj):
        return str(obj.user.uuid) if obj.user and getattr(obj.user, "uuid", None) else None


class GenerateCodeSerializer(serializers.Serializer):
    """Optional body for generate-code: duration_minutes."""
    duration_minutes = serializers.IntegerField(default=60, min_value=1, max_value=10080)  # max 1 week
