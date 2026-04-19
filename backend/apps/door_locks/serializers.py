"""
DRF serializers for door_locks app — aligned with public.door_lock / access_log (FinalDB).
"""
from rest_framework import serializers

from .cardlock_display import card_id_for_masking, enrichment_for_door_lock
from .models import CardLockInboundEvent, DoorLock, AccessLog


class DoorLockSerializer(serializers.ModelSerializer):
    """public.door_lock — exact columns."""

    class Meta:
        model = DoorLock
        fields = [
            "id",
            "room_id",
            "lock_serial_number",
            "card_id",
            "access_code",
            "last_accessed",
            "status",
            "battery_level",
            "firmware_version",
        ]
        read_only_fields = fields


class LockCommandSerializer(serializers.Serializer):
    """Body for lock/unlock: action."""
    action = serializers.ChoiceField(choices=["lock", "unlock"])


class CardRegistrationSerializer(serializers.Serializer):
    """Body for registering a card."""
    card_id = serializers.CharField(max_length=255, allow_blank=False)


class AccessLogSerializer(serializers.ModelSerializer):
    """public.access_log — exact columns."""

    class Meta:
        model = AccessLog
        fields = [
            "id",
            "lock_id",
            "user_id",
            "access_time",
            "access_method",
            "success",
            "error_message",
        ]
        read_only_fields = fields


class GenerateCodeSerializer(serializers.Serializer):
    """Optional body for generate-code: duration_minutes."""
    duration_minutes = serializers.IntegerField(default=60, min_value=1, max_value=10080)  # max 1 week


class AdminUnlockSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)


def _mask_secret(value: str, visible: int = 4) -> str:
    s = (value or "").strip()
    if not s:
        return "—"
    if len(s) <= visible:
        return "••••"
    return "••••" + s[-visible:]


class AdminDoorLockListSerializer(serializers.ModelSerializer):
    """Admin list: numeric id, room_number, API `status` as online/offline/error."""

    room_id = serializers.IntegerField(source="room.id", read_only=True, allow_null=True)
    room_number = serializers.CharField(source="room.room_number", read_only=True, allow_null=True)
    status = serializers.SerializerMethodField()
    card_id_masked = serializers.SerializerMethodField()
    mdb_card_count = serializers.SerializerMethodField()
    mdb_room_type = serializers.SerializerMethodField()

    class Meta:
        model = DoorLock
        fields = [
            "id",
            "room_id",
            "room_number",
            "lock_serial_number",
            "status",
            "battery_level",
            "last_accessed",
            "firmware_version",
            "card_id_masked",
            "card_holder",
            "mdb_card_status",
            "room_status_mdb",
            "mdb_card_count",
            "mdb_room_type",
        ]
        read_only_fields = fields

    def _enrich_once(self, obj: DoorLock) -> dict:
        pl = getattr(obj, "_enrich_payload", None)
        if pl is not None:
            return pl
        lk = self.context.get("cardinfo_lookup")
        pl = enrichment_for_door_lock(obj, cardinfo_lookup=lk if isinstance(lk, dict) else None)
        setattr(obj, "_enrich_payload", pl)
        return pl

    def get_status(self, obj):
        s = (obj.status or "").lower()
        if s == "active":
            return "online"
        if s in ("inactive", "disabled"):
            return "offline"
        return "error"

    def get_card_id_masked(self, obj):
        ex = self._enrich_once(obj)
        return _mask_secret(card_id_for_masking(obj, ex))

    def get_mdb_card_count(self, obj):
        return self._enrich_once(obj).get("mdb_card_count")

    def get_mdb_room_type(self, obj):
        return self._enrich_once(obj).get("mdb_room_type") or ""

    def to_representation(self, instance):
        data = super().to_representation(instance)
        ex = self._enrich_once(instance)
        for k in ("room_status_mdb", "card_holder", "mdb_card_status"):
            if ex.get(k) and not (data.get(k) or "").strip():
                data[k] = ex[k]
        if ex.get("mdb_card_count") is not None and data.get("mdb_card_count") is None:
            data["mdb_card_count"] = ex["mdb_card_count"]
        if ex.get("mdb_room_type") and not (data.get("mdb_room_type") or "").strip():
            data["mdb_room_type"] = ex["mdb_room_type"]
        ex_mask = card_id_for_masking(instance, ex)
        data["card_id_masked"] = _mask_secret(ex_mask)
        return data


class AdminDoorLockDetailSerializer(AdminDoorLockListSerializer):
    room = serializers.SerializerMethodField()
    card_id = serializers.SerializerMethodField()
    access_code = serializers.SerializerMethodField()

    class Meta(AdminDoorLockListSerializer.Meta):
        fields = AdminDoorLockListSerializer.Meta.fields + ["room", "card_id", "access_code"]

    def get_room(self, obj):
        r = obj.room
        if not r:
            return None
        rt = getattr(r, "room_type", None)
        type_name = ""
        if rt is not None:
            type_name = getattr(rt, "type", "") or str(rt)
        return {
            "id": r.id,
            "number": r.room_number,
            "type": type_name,
        }

    def get_card_id(self, obj):
        ex = self._enrich_once(obj)
        raw = card_id_for_masking(obj, ex)
        if raw:
            return _mask_secret(raw)
        return _mask_secret(obj.card_id)

    def get_access_code(self, obj):
        return _mask_secret(obj.access_code)


class AdminAccessLogSerializer(serializers.ModelSerializer):
    user = serializers.SerializerMethodField()
    booking = serializers.SerializerMethodField()

    class Meta:
        model = AccessLog
        fields = [
            "id",
            "access_time",
            "access_method",
            "success",
            "user",
            "booking",
            "error_message",
        ]
        read_only_fields = fields

    def get_user(self, obj):
        u = obj.user
        if not u:
            return None
        name = (u.get_full_name() or "").strip() or (u.username or u.email or "")
        return {"id": u.id, "name": name, "email": u.email or ""}

    def get_booking(self, obj):
        # No FK on AccessLog; optional future link. Always null for now.
        return None


class CardLockInboundEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = CardLockInboundEvent
        fields = [
            "id",
            "created_at",
            "hotel_id",
            "device_id",
            "source",
            "source_table",
            "source_key",
            "event_type",
            "event_time",
            "data",
            "remote_ip",
        ]
        read_only_fields = fields


class CardLockIngestSerializer(serializers.Serializer):
    """Body from website_sync agent POST."""

    hotel_id = serializers.CharField(max_length=64)
    device_id = serializers.CharField(max_length=128)
    source = serializers.CharField(max_length=64, allow_blank=True, default="")
    source_table = serializers.CharField(max_length=64)
    source_key = serializers.CharField(max_length=255)
    event_type = serializers.CharField(max_length=64)
    event_time = serializers.CharField(required=False, allow_blank=True, default="")
    data = serializers.JSONField(required=False, allow_null=True)
