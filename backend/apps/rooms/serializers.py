"""
DRF serializers for rooms — new_schema: room_type, room_status, buildings, rooms, room_images.
Amenities for guests come from `room_platforms` boolean flags (wifi, air_conditioning, …), not `room_amenity`.
"""
from decimal import Decimal

from rest_framework import serializers
from rest_framework.fields import empty

from apps.bookings.models import Review, Platform, RoomPlatform

from .availability_calendar import default_detail_calendar_days
from .media_urls import normalize_room_image_url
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


def room_platform_amenity_catalog() -> list[dict]:
    """Active rows from ``amenity`` table (admin-managed catalog)."""
    try:
        rows = Amenity.objects.filter(is_active=True).order_by("sort_order", "name")
        return [{"id": a.id, "name": a.name, "code": a.code} for a in rows]
    except Exception:
        return [
            {"id": i, "name": label, "code": field}
            for i, (field, label) in enumerate(ROOM_PLATFORM_AMENITY_FLAGS, start=1)
        ]

_ROOM_PLATFORM_AGG_ATTR = "_skyline_room_platform_agg"


def get_room_platform_agg(obj) -> tuple[list[dict], str | None]:
    """
    Single pass over prefetched `room_platforms`: amenity list + view_type.
    Cached on the instance so list serializers do not iterate links twice.
    """
    existing = getattr(obj, _ROOM_PLATFORM_AGG_ATTR, None)
    if existing is not None:
        return existing
    merged = {field: False for field, _ in ROOM_PLATFORM_AMENITY_FLAGS}
    view_type: str | None = None
    try:
        links = list(obj.room_platforms.all())
    except Exception:
        empty: tuple[list[dict], str | None] = ([], None)
        setattr(obj, _ROOM_PLATFORM_AGG_ATTR, empty)
        return empty
    for rp in links:
        for field, _ in ROOM_PLATFORM_AMENITY_FLAGS:
            if getattr(rp, field, False):
                merged[field] = True
        if view_type is None and getattr(rp, "balcony", False):
            view_type = "Balcony view"
    out: list[dict] = []
    for i, (field, label) in enumerate(ROOM_PLATFORM_AMENITY_FLAGS, start=1):
        if merged[field]:
            out.append({"id": i, "name": label})
    result = (out, view_type)
    setattr(obj, _ROOM_PLATFORM_AGG_ATTR, result)
    return result


def amenities_from_room_platforms(obj) -> list[dict]:
    """OR boolean amenity flags across all `room_platforms` rows (Booking.com / OTA sync may use several)."""
    return get_room_platform_agg(obj)[0]


class RoomImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomImage
        fields = ["id", "image_url", "image_order", "is_primary"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["image_url"] = normalize_room_image_url(data.get("image_url"))
        return data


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
    display_name = serializers.SerializerMethodField()

    class Meta(RoomSerializer.Meta):
        fields = list(RoomSerializer.Meta.fields) + [
            "price_per_night",
            "status",
            "status_display",
            "amenities",
            "max_occupancy",
            "view_type",
            "display_name",
        ]

    def get_display_name(self, obj):
        name = (obj.room_name or "").strip()
        if name:
            return name
        if obj.room_type_id and getattr(obj, "room_type", None):
            rt = (obj.room_type.type or "").strip()
            if rt:
                return f"{rt} room"
        return "Room"

    def get_status(self, obj):
        return obj.status

    def get_status_display(self, obj):
        s = (obj.status or "").replace("_", " ")
        return s[:1].upper() + s[1:] if s else ""

    def get_amenities(self, obj):
        platform_list = get_room_platform_agg(obj)[0]
        seen_names: set[str] = set()
        out: list[dict] = []
        try:
            from django.db import connection

            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT a.id, a.name
                    FROM room_amenity ra
                    INNER JOIN amenity a ON a.id = ra.amenity_id
                    WHERE ra.room_id = %s
                    ORDER BY a.name
                    """,
                    [obj.pk],
                )
                for row in cursor.fetchall():
                    aid, name = row[0], row[1]
                    lk = (name or "").strip().lower()
                    if lk and lk not in seen_names:
                        seen_names.add(lk)
                        out.append({"id": aid, "name": name})
        except Exception:
            pass
        for item in platform_list:
            name = (item.get("name") or "").strip()
            lk = name.lower()
            if lk and lk not in seen_names:
                seen_names.add(lk)
                out.append(item)
        return out

    def get_view_type(self, obj):
        """No dedicated DB column; infer from OTA `room_platforms` flags (e.g. balcony)."""
        return get_room_platform_agg(obj)[1]


class RoomDetailSerializer(RoomListSerializer):
    """Adds guest-facing description when `rooms` has no dedicated description column."""

    description = serializers.SerializerMethodField()
    availability_calendar = serializers.SerializerMethodField()

    class Meta(RoomListSerializer.Meta):
        fields = list(RoomListSerializer.Meta.fields) + ["description", "availability_calendar"]

    def get_availability_calendar(self, obj):
        """~90 nights from server today; same logic as GET …/availability/ (for SPA when that path 404s)."""
        return default_detail_calendar_days(obj)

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
    # Admin dashboard sends slug + image URLs; not DB columns on Room.
    status = serializers.CharField(write_only=True, required=False, allow_blank=True)
    images = serializers.ListField(
        child=serializers.CharField(allow_blank=True),
        write_only=True,
        required=False,
    )
    amenity_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        write_only=True,
        required=False,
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
            "status",
            "images",
            "amenity_ids",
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

    def _apply_status_slug(self, room, status_slug):
        if status_slug is None:
            return
        s = (status_slug or "").strip()
        if not s:
            return
        rs = RoomStatus.objects.filter(status__iexact=s).first()
        if rs:
            room.room_status = rs
            room.save(update_fields=["room_status_id"])

    def _replace_images(self, room, image_urls):
        if image_urls is None:
            return
        room.images.all().delete()
        for i, raw in enumerate(image_urls):
            url = normalize_room_image_url(raw)
            if not url:
                continue
            RoomImage.objects.create(
                room=room,
                image_url=url,
                image_order=i,
                is_primary=(i == 0),
            )

    def _sync_room_amenities(self, room, amenity_ids):
        """Persist amenity picks on `room_platforms` boolean columns (primary). Legacy `room_amenity` optional."""
        self._sync_room_platform_amenity_flags(room, amenity_ids)
        if amenity_ids is None:
            return
        from django.db import connection

        try:
            with connection.cursor() as cursor:
                cursor.execute("DELETE FROM room_amenity WHERE room_id = %s", [room.pk])
                for aid in amenity_ids:
                    if aid is None:
                        continue
                    cursor.execute(
                        "INSERT INTO room_amenity (room_id, amenity_id) VALUES (%s, %s)",
                        [room.pk, int(aid)],
                    )
        except Exception:
            pass

    def _sync_room_platform_amenity_flags(self, room, amenity_ids):
        """Map amenity catalog rows with ``platform_flag`` to wifi/tv/… on one canonical RoomPlatform row."""
        if amenity_ids is None:
            return
        selected: set[str] = set()
        try:
            ids = [int(aid) for aid in amenity_ids if aid is not None]
        except (TypeError, ValueError):
            return
        if not ids:
            selected = set()
        else:
            for amenity in Amenity.objects.filter(pk__in=ids, is_active=True):
                flag = (amenity.platform_flag or "").strip()
                if flag:
                    selected.add(flag)

        platform = Platform.objects.order_by("id").first()
        if not platform:
            return

        price = room.websites_price_per_night
        if price is None:
            price = Decimal("0.00")

        rp = RoomPlatform.objects.filter(room=room, platform=platform).first()
        if rp is None:
            RoomPlatform.objects.create(
                room=room,
                platform=platform,
                platform_price_usd=price,
                usd_exchange_rate=Decimal("1.0000"),
                **{field: (field in selected) for field, _ in ROOM_PLATFORM_AMENITY_FLAGS},
            )
            return

        for field, _ in ROOM_PLATFORM_AMENITY_FLAGS:
            setattr(rp, field, field in selected)
        rp.save(update_fields=[f for f, _ in ROOM_PLATFORM_AMENITY_FLAGS])

    def create(self, validated_data):
        amenity_ids = validated_data.pop("amenity_ids", None)
        status_slug = validated_data.pop("status", None)
        image_urls = validated_data.pop("images", None)
        room = super().create(validated_data)
        self._apply_status_slug(room, status_slug)
        self._replace_images(room, image_urls)
        self._sync_room_amenities(room, amenity_ids)
        return room

    def update(self, instance, validated_data):
        amenity_ids = validated_data.pop("amenity_ids", empty)
        status_slug = validated_data.pop("status", None)
        had_images = "images" in getattr(self, "initial_data", {})
        image_urls = validated_data.pop("images", None) if had_images else None
        room = super().update(instance, validated_data)
        self._apply_status_slug(room, status_slug)
        if had_images:
            self._replace_images(room, image_urls)
        if amenity_ids is not empty:
            self._sync_room_amenities(room, amenity_ids)
        return room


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
