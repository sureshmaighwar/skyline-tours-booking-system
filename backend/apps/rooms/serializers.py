"""
DRF serializers for rooms — new_schema: room_type, room_status, buildings, rooms, room_images.
Amenities for guests come from `room_platforms` boolean flags (wifi, air_conditioning, …), not `room_amenity`.
"""
from rest_framework import serializers

from apps.bookings.models import Review, Platform, RoomPlatform

from .models import RoomType, Amenity, Room, RoomImage, RoomStatus, Building

# (model_field, display label) — order matches typical UI grouping
ROOM_PLATFORM_AMENITY_FLAGS = (
    ("wifi", "WiFi"),
    ("air_conditioning", "Air conditioning"),
    ("heating", "Heating"),
    ("parking", "Parking"),
    ("tv", "TV"),
    ("mini_bar", "Mini bar"),
    ("safe", "Safe"),
    ("balcony", "Balcony"),
    ("hair_dryer", "Hair dryer"),
    ("kitchen", "Kitchen"),
)


def amenities_from_room_platforms(obj) -> list[dict]:
    """OR boolean amenity flags across all `room_platforms` rows (Booking.com / OTA sync may use several)."""
    merged = {field: False for field, _ in ROOM_PLATFORM_AMENITY_FLAGS}
    try:
        links = obj.room_platforms.all()
    except Exception:
        return []
    for rp in links:
        for field, _ in ROOM_PLATFORM_AMENITY_FLAGS:
            if getattr(rp, field, False):
                merged[field] = True
    out: list[dict] = []
    for i, (field, label) in enumerate(ROOM_PLATFORM_AMENITY_FLAGS, start=1):
        if merged[field]:
            out.append({"id": i, "name": label})
    return out


class RoomImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomImage
        fields = ["id", "image_url", "image_order", "is_primary"]


class RoomSerializer(serializers.ModelSerializer):
    """Canonical read/write shape for Room (new schema)."""

    room_type_name = serializers.CharField(
        source="room_type.type", read_only=True, allow_null=True
    )
    room_status_name = serializers.CharField(
        source="room_status.status", read_only=True, allow_null=True
    )
    building_name = serializers.CharField(
        source="building.building_name", read_only=True, allow_null=True
    )
    building_address = serializers.CharField(
        source="building.address", read_only=True, allow_null=True
    )
    images = RoomImageSerializer(many=True, read_only=True)

    class Meta:
        model = Room
        fields = [
            "id",
            "room_name",
            "room_number",
            "building",
            "building_name",
            "building_address",
            "floor_number",
            "capacity",
            "max_beds",
            "area_m2",
            "bathrooms",
            "room_type",
            "room_type_name",
            "room_status",
            "room_status_name",
            "websites_price_per_night",
            "is_available",
            "activation_date",
            "deactivation_date",
            "created_at",
            "updated_at",
            "images",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_room_number(self, value):
        instance = getattr(self, "instance", None)
        qs = Room.objects.filter(room_number__iexact=value)
        if instance:
            qs = qs.exclude(pk=instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                "A room with this room number already exists."
            )
        return value

    def validate_websites_price_per_night(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Price cannot be negative.")
        return value


class RoomTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomType
        fields = ["id", "type"]
        read_only_fields = ["id"]


class AmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = ["id", "name", "description"]
        read_only_fields = ["id"]


class PlatformSerializer(serializers.ModelSerializer):
    class Meta:
        model = Platform
        fields = ["id", "name", "commission_rate"]
        read_only_fields = ["id"]


class RoomPlatformSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomPlatform
        fields = ["room_id", "platform_id", "platform_price_usd"]


class RoomListSerializer(RoomSerializer):
    """Public list/detail: nested room_type + legacy keys for older clients."""

    room_type = RoomTypeSerializer(read_only=True)
    price_per_night = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        source="websites_price_per_night",
        read_only=True,
    )
    status = serializers.SerializerMethodField()
    status_display = serializers.SerializerMethodField()
    max_occupancy = serializers.IntegerField(source="capacity", read_only=True)
    amenities = serializers.SerializerMethodField()
    view_type = serializers.SerializerMethodField()

    class Meta(RoomSerializer.Meta):
        fields = list(RoomSerializer.Meta.fields) + [
            "price_per_night",
            "status",
            "status_display",
            "amenities",
            "max_occupancy",
            "view_type",
        ]

    def get_status(self, obj):
        return obj.status

    def get_status_display(self, obj):
        s = (obj.status or "").replace("_", " ")
        return s[:1].upper() + s[1:] if s else ""

    def get_amenities(self, obj):
        return amenities_from_room_platforms(obj)

    def get_view_type(self, obj):
        """No dedicated DB column; infer from OTA `room_platforms` flags (e.g. balcony)."""
        for rp in obj.room_platforms.all():
            if getattr(rp, "balcony", False):
                return "Balcony view"
        return None


class RoomDetailSerializer(RoomListSerializer):
    """Adds guest-facing description when `rooms` has no dedicated description column."""

    description = serializers.SerializerMethodField()

    class Meta(RoomListSerializer.Meta):
        fields = list(RoomListSerializer.Meta.fields) + ["description"]

    def get_description(self, obj):
        for rp in obj.room_platforms.all():
            if getattr(rp, "is_active", True) and rp.description:
                t = str(rp.description).strip()
                if t:
                    return t
        name = (obj.room_name or "").strip()
        parts = []
        if name:
            parts.append(name)
        if obj.room_type_id and getattr(obj, "room_type", None):
            rt = obj.room_type.type or ""
            if rt and rt.lower() not in name.lower():
                parts.append(
                    f"This {rt.lower()} accommodates up to {obj.capacity} guests."
                )
        if obj.building_id and getattr(obj, "building", None) and obj.building.building_name:
            bn = obj.building.building_name.strip()
            if bn and bn.lower() not in name.lower():
                parts.append(f"Located in {bn}.")
        return "\n\n".join(parts) if parts else None


class RoomCreateUpdateSerializer(serializers.ModelSerializer):
    """Create/update aligned with public.rooms (new_schema)."""

    room_type = serializers.PrimaryKeyRelatedField(
        queryset=RoomType.objects.all(),
        required=False,
        allow_null=True,
    )
    room_status = serializers.PrimaryKeyRelatedField(
        queryset=RoomStatus.objects.all(),
        required=False,
        allow_null=True,
    )
    building = serializers.PrimaryKeyRelatedField(
        queryset=Building.objects.all(),
        required=False,
        allow_null=True,
    )
    price_per_night = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        source="websites_price_per_night",
    )

    class Meta:
        model = Room
        fields = [
            "room_number",
            "room_name",
            "building",
            "room_type",
            "room_status",
            "floor_number",
            "capacity",
            "max_beds",
            "area_m2",
            "bathrooms",
            "price_per_night",
            "is_available",
            "activation_date",
            "deactivation_date",
        ]

    def validate_room_number(self, value):
        instance = getattr(self, "instance", None)
        qs = Room.objects.filter(room_number__iexact=value)
        if instance:
            qs = qs.exclude(pk=instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A room with this room number already exists.")
        return value

    def validate_price_per_night(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Price cannot be negative.")
        return value


class RoomAvailabilityQuerySerializer(serializers.Serializer):
    """Query params for availability: availability_date or check_in + check_out."""

    availability_date = serializers.DateField(required=False)
    check_in = serializers.DateField(required=False)
    check_out = serializers.DateField(required=False)

    def validate(self, attrs):
        if attrs.get("availability_date"):
            return attrs
        check_in = attrs.get("check_in")
        check_out = attrs.get("check_out")
        if not check_in or not check_out:
            raise serializers.ValidationError(
                "Provide availability_date or both check_in and check_out."
            )
        if check_out <= check_in:
            raise serializers.ValidationError("check_out must be after check_in.")
        return attrs


class RoomAvailabilityUpdateSerializer(serializers.Serializer):
    """POST body for admin to update availability (status slug matches room_status.status)."""

    status = serializers.CharField(required=False)
    is_available = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Provide status and/or is_available.")
        return attrs


class RoomPublicReviewSerializer(serializers.ModelSerializer):
    """Read-only review for room detail (from completed stays)."""

    user_name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "user_name", "rating", "comment", "created_at"]

    def get_user_name(self, obj):
        booking = obj.booking
        user = booking.user
        if user is not None:
            name = (user.get_full_name() or "").strip()
            if name:
                return name
            return user.email or "Guest"
        return "Guest"
