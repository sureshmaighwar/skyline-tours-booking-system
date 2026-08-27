"""
Admin dashboard serializers - stats, trends, reports, settings.
"""
import json
import re
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.html import strip_tags
from rest_framework import serializers

from apps.accounts.models import UserRole, UserType
from apps.accounts.phone_normalizer import normalize_phone_for_storage
from apps.bookings.models import Booking, OtaRoomMapping, Platform, _merge_guest_notes, _split_guest_notes
from apps.rooms.models import Building, Floor, Room, RoomType
from apps.bookings.models import RoomPlatform, Platform


class DashboardStatsSerializer(serializers.Serializer):
    """GET /stats/ - total rooms, today's bookings, occupancy rate, revenue."""
    total_rooms = serializers.IntegerField(read_only=True)
    todays_bookings = serializers.IntegerField(read_only=True)
    occupancy_rate = serializers.FloatField(read_only=True)
    revenue = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)


class BookingTrendSerializer(serializers.Serializer):
    """One point in bookings trend (last 30 days)."""
    date = serializers.DateField(read_only=True)
    count = serializers.IntegerField(read_only=True)


class BookingTrendResponseSerializer(serializers.Serializer):
    """GET /stats/bookings-trend/."""
    trend = BookingTrendSerializer(many=True, read_only=True)


class RevenueTrendSerializer(serializers.Serializer):
    """One point in revenue trend (last 12 months)."""
    month = serializers.CharField(read_only=True)  # YYYY-MM
    year = serializers.IntegerField(read_only=True)
    month_number = serializers.IntegerField(read_only=True)
    revenue = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    count = serializers.IntegerField(read_only=True)


class RevenueTrendResponseSerializer(serializers.Serializer):
    """GET /stats/revenue-trend/."""
    trend = RevenueTrendSerializer(many=True, read_only=True)


class OccupancyByRoomTypeSerializer(serializers.Serializer):
    """Occupancy rate by room type."""
    room_type_id = serializers.IntegerField(read_only=True)
    room_type_code = serializers.CharField(read_only=True)
    room_type_name = serializers.CharField(read_only=True)
    total_rooms = serializers.IntegerField(read_only=True)
    room_nights_available = serializers.IntegerField(read_only=True)
    room_nights_booked = serializers.IntegerField(read_only=True)
    occupancy_rate = serializers.FloatField(read_only=True)


class OccupancyReportSerializer(serializers.Serializer):
    """GET /stats/occupancy-rate/ - by room type."""
    by_room_type = OccupancyByRoomTypeSerializer(many=True, read_only=True)
    overall_occupancy_rate = serializers.FloatField(read_only=True)


class TodayStatsSerializer(serializers.Serializer):
    """GET /stats/today/ - today's check-ins, check-outs, new bookings."""
    check_ins = serializers.IntegerField(read_only=True)
    check_outs = serializers.IntegerField(read_only=True)
    new_bookings = serializers.IntegerField(read_only=True)


class BookingStatusUpdateSerializer(serializers.Serializer):
    """PUT /bookings|reservations/{id}/status/. Accept booking_status or reservation_status."""

    booking_status = serializers.ChoiceField(
        choices=["confirmed", "cancelled", "completed"],
        required=False,
    )
    reservation_status = serializers.ChoiceField(
        choices=["confirmed", "cancelled", "completed"],
        required=False,
    )

    def validate(self, attrs):
        st = attrs.get("reservation_status") or attrs.get("booking_status")
        if not st:
            raise serializers.ValidationError(
                {"reservation_status": "This field is required (or send booking_status)."}
            )
        attrs["_resolved_status"] = st
        return attrs


class RoomStatusUpdateSerializer(serializers.Serializer):
    """PUT /rooms/{id}/status/ - toggle availability."""
    status = serializers.ChoiceField(
        choices=["available", "booked", "maintenance"],
        required=True,
    )


class BulkRoomUpdateSerializer(serializers.Serializer):
    """POST /rooms/bulk-update/ - bulk operations."""

    room_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )
    action = serializers.ChoiceField(
        choices=[
            "set_available",
            "set_maintenance",
            "set_booked",
            "set_price",
            "deactivate",
            "activate",
            "assign_room_type",
        ],
        required=True,
    )
    price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        min_value=Decimal("0"),
    )
    room_type_id = serializers.IntegerField(required=False, min_value=1)

    def validate(self, attrs):
        action = attrs["action"]
        if action == "set_price" and attrs.get("price") is None:
            raise serializers.ValidationError({"price": "Required when action is set_price."})
        if action == "assign_room_type" and not attrs.get("room_type_id"):
            raise serializers.ValidationError({"room_type_id": "Required when action is assign_room_type."})
        return attrs


class BulkRoomDeleteSerializer(serializers.Serializer):
    """POST /rooms/bulk-delete/ — soft deactivate and/or hard delete when safe."""

    room_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )
    hard_delete = serializers.BooleanField(default=False)


class RoomImportOptionsSerializer(serializers.Serializer):
    skip_existing = serializers.BooleanField(default=True)
    deactivate_legacy = serializers.BooleanField(default=False)
    deactivate_non_catalog = serializers.BooleanField(default=False)
    with_platform_prices = serializers.BooleanField(default=True)
    replace_inventory = serializers.BooleanField(default=False)


class RoomTypeAdminSerializer(serializers.ModelSerializer):
    """Room type catalog CRUD (PostgreSQL check-compatible labels)."""

    room_count = serializers.SerializerMethodField()
    listed_room_count = serializers.SerializerMethodField()

    class Meta:
        model = RoomType
        fields = [
            "id",
            "type",
            "default_price_usd",
            "description",
            "default_capacity",
            "default_area_m2",
            "default_floor_number",
            "sort_order",
            "room_count",
            "listed_room_count",
        ]
        read_only_fields = ["id", "room_count", "listed_room_count"]

    def get_room_count(self, obj):
        return obj.rooms.count()

    def get_listed_room_count(self, obj):
        return obj.rooms.filter(is_available=True).count()

    def validate_type(self, value):
        from apps.rooms.inventory_import import ALLOWED_ROOM_TYPE_LABELS

        v = (value or "").strip()
        if v not in ALLOWED_ROOM_TYPE_LABELS:
            raise serializers.ValidationError(
                f"Type must be one of: {', '.join(sorted(ALLOWED_ROOM_TYPE_LABELS))}."
            )
        return v


class AmenityAdminSerializer(serializers.ModelSerializer):
    room_count = serializers.SerializerMethodField()

    class Meta:
        from apps.rooms.models import Amenity

        model = Amenity
        fields = [
            "id",
            "name",
            "code",
            "description",
            "platform_flag",
            "sort_order",
            "is_active",
            "room_count",
        ]
        read_only_fields = ["id", "room_count"]

    def get_room_count(self, obj):
        from django.db import connection

        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT COUNT(DISTINCT room_id) FROM room_amenity WHERE amenity_id = %s",
                    [obj.pk],
                )
                row = cursor.fetchone()
                return int(row[0]) if row else 0
        except Exception:
            return 0

    def validate_code(self, value):
        import re

        v = (value or "").strip().lower().replace(" ", "_")
        if not re.match(r"^[a-z0-9_]+$", v):
            raise serializers.ValidationError(
                "Code must use lowercase letters, numbers, and underscores only."
            )
        return v

    def validate_platform_flag(self, value):
        if not value:
            return None
        from apps.rooms.serializers import ROOM_PLATFORM_AMENITY_FLAGS

        allowed = {f for f, _ in ROOM_PLATFORM_AMENITY_FLAGS}
        v = (value or "").strip()
        if v not in allowed:
            raise serializers.ValidationError(f"platform_flag must be one of: {', '.join(sorted(allowed))} or empty.")
        return v


class BuildingAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = Building
        fields = ["id", "building_name", "building_number", "area", "address"]
        read_only_fields = ["id"]


class FloorAdminSerializer(serializers.ModelSerializer):
    building_name = serializers.CharField(source="building.building_name", read_only=True)

    class Meta:
        model = Floor
        fields = [
            "id",
            "building",
            "building_name",
            "floor_number",
            "label",
            "is_active",
            "sort_order",
        ]
        read_only_fields = ["id", "building_name"]


class AdminRoomPlatformSerializer(serializers.ModelSerializer):
    platform_name = serializers.CharField(source="platform.name", read_only=True)

    class Meta:
        model = RoomPlatform
        fields = [
            "id",
            "room",
            "platform",
            "platform_name",
            "platform_price_usd",
            "usd_exchange_rate",
            "description",
            "platform_room_url",
            "wifi",
            "air_conditioning",
            "heating",
            "parking",
            "tv",
            "mini_bar",
            "safe",
            "balcony",
            "hair_dryer",
            "kitchen",
            "is_active",
            "last_synced_at",
        ]
        read_only_fields = ["id", "platform_name", "last_synced_at"]


class AdminRoomListSerializer(serializers.Serializer):
    """Admin list: RoomListSerializer fields + reservation flags for delete UX."""

    def to_representation(self, instance):
        from apps.rooms.serializers import RoomListSerializer

        data = RoomListSerializer(instance, context=self.context).data
        if hasattr(instance, "_has_any_reservations"):
            data["has_any_reservations"] = bool(instance._has_any_reservations)
        else:
            data["has_any_reservations"] = instance.reservations.exists()
        if hasattr(instance, "_has_active_reservations"):
            data["has_active_reservations"] = bool(instance._has_active_reservations)
        else:
            data["has_active_reservations"] = instance.reservations.filter(canceled=False).exists()
        return data


class AdminRoomDetailSerializer(serializers.Serializer):
    """Admin retrieve: room detail + platform rate rows."""

    def to_representation(self, instance):
        from apps.rooms.serializers import RoomDetailSerializer

        data = RoomDetailSerializer(instance, context=self.context).data
        rates = AdminRoomPlatformSerializer(
            instance.room_platforms.select_related("platform").all(),
            many=True,
        ).data
        data["platform_rates"] = rates
        data["has_active_reservations"] = instance.reservations.filter(canceled=False).exists()
        data["has_any_reservations"] = instance.reservations.exists()
        return data


class ScheduleMaintenanceSerializer(serializers.Serializer):
    """POST /rooms/{id}/maintenance/."""
    start_datetime = serializers.DateTimeField(required=True)
    end_datetime = serializers.DateTimeField(required=True)
    maintenance_type = serializers.ChoiceField(
        choices=["cleaning", "repair", "inspection", "deep_clean"],
        required=True,
    )
    notes = serializers.CharField(required=False, allow_blank=True)


class CustomerRoleUpdateSerializer(serializers.Serializer):
    """PUT /customers/{id}/role/ - super_admin only."""
    role = serializers.ChoiceField(
        choices=["customer", "receptionist", "manager", "maintenance", "super_admin"],
        required=True,
    )


class CustomerCreateUpdateSerializer(serializers.Serializer):
    """POST /customers/ (create) and PUT/PATCH /customers/{id}/ (update)."""
    email = serializers.EmailField(required=True)
    first_name = serializers.CharField(required=False, allow_blank=True, default="")
    last_name = serializers.CharField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(required=False, allow_blank=True, default="")
    password = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def validate_phone(self, value):
        if value is None or not str(value).strip():
            return None
        normalized = normalize_phone_for_storage(value, None)
        if not normalized:
            raise serializers.ValidationError(
                "Could not parse this phone number. Add a country code (e.g. +92) or check the digits."
            )
        return normalized


class EmployeeListSerializer(serializers.Serializer):
    """Admin employee list."""
    id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(read_only=True)
    username = serializers.CharField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    phone = serializers.CharField(read_only=True)
    role = serializers.CharField(read_only=True)
    user_type_id = serializers.SerializerMethodField()
    user_type = serializers.SerializerMethodField()
    is_active = serializers.BooleanField(read_only=True)
    date_joined = serializers.DateTimeField(read_only=True)

    def get_user_type_id(self, obj):
        return obj.user_type_id

    def get_user_type(self, obj):
        if not obj.user_type_id:
            return None
        return {"id": obj.user_type_id, "type": obj.user_type.type}


class EmployeeCreateUpdateSerializer(serializers.Serializer):
    """POST /employees/ (create) and PUT/PATCH /employees/{id}/ (update)."""
    email = serializers.EmailField(required=True)
    first_name = serializers.CharField(required=False, allow_blank=True, default="")
    last_name = serializers.CharField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(required=False, allow_blank=True, write_only=True)
    role = serializers.ChoiceField(
        choices=[
            UserRole.SUPER_ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.RECEPTIONIST.value,
            UserRole.MAINTENANCE.value,
            UserRole.STAFF.value,
            UserRole.HOUSEKEEPING.value,
        ],
        required=True,
    )

    def validate_phone(self, value):
        if value is None or not str(value).strip():
            return None
        normalized = normalize_phone_for_storage(value, None)
        if not normalized:
            raise serializers.ValidationError(
                "Could not parse this phone number. Add a country code (e.g. +92) or check the digits."
            )
        return normalized


class RevenueReportSerializer(serializers.Serializer):
    """GET /reports/revenue/ - date range, room type filters."""
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)
    room_type_id = serializers.IntegerField(required=False)
    total_revenue = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    booking_count = serializers.IntegerField(read_only=True)
    by_month = serializers.ListField(read_only=True)  # list of {month, revenue, count}


class OccupancyReportResponseSerializer(serializers.Serializer):
    """GET /reports/occupancy/ - date range, by room/type."""
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)
    by_room_type = serializers.ListField(read_only=True)
    by_room = serializers.ListField(read_only=True, required=False)


class CustomerReportSerializer(serializers.Serializer):
    """GET /reports/customers/ - new vs returning, top customers."""
    new_customers_count = serializers.IntegerField(read_only=True)
    returning_customers_count = serializers.IntegerField(read_only=True)
    top_customers = serializers.ListField(read_only=True)  # list of {user_id, email, booking_count, total_spent}


class ReportExportSerializer(serializers.Serializer):
    """POST /reports/export/ - format, report type, and optional columns to include."""
    format = serializers.ChoiceField(choices=["csv", "excel", "pdf"], required=True)
    report_type = serializers.ChoiceField(
        choices=[
            "revenue",
            "occupancy",
            "customers",
            "bookings",
            "reservations",
            "transactions",
        ],
        required=True,
    )
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)
    columns = serializers.ListField(
        child=serializers.CharField(allow_blank=False),
        required=False,
        allow_empty=True,
    )


class CustomerListSerializer(serializers.Serializer):
    """Admin customer list."""
    id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(read_only=True)
    username = serializers.CharField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    phone = serializers.CharField(read_only=True)
    role = serializers.CharField(read_only=True)
    user_type_id = serializers.SerializerMethodField()
    user_type = serializers.SerializerMethodField()
    is_active = serializers.BooleanField(read_only=True)
    is_verified = serializers.BooleanField(read_only=True)
    date_joined = serializers.DateTimeField(read_only=True)

    def get_user_type_id(self, obj):
        return obj.user_type_id

    def get_user_type(self, obj):
        if not obj.user_type_id:
            return None
        return {"id": obj.user_type_id, "type": obj.user_type.type}


class CustomerDetailSerializer(serializers.Serializer):
    """Admin customer detail with booking history (built in view)."""
    id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(read_only=True)
    username = serializers.CharField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    phone = serializers.CharField(read_only=True)
    role = serializers.CharField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    is_verified = serializers.BooleanField(read_only=True)
    date_joined = serializers.DateTimeField(read_only=True)
    booking_count = serializers.IntegerField(required=False)
    booking_history = serializers.ListField(required=False)


class SystemHealthLogsQuerySerializer(serializers.Serializer):
    """Query params for GET /system-health/logs/."""
    severity = serializers.ChoiceField(choices=["critical", "error", "warning", "info"], required=False)
    module = serializers.CharField(required=False)
    search = serializers.CharField(required=False)
    date_from = serializers.DateTimeField(required=False)
    date_to = serializers.DateTimeField(required=False)
    page = serializers.IntegerField(required=False, default=1)
    page_size = serializers.IntegerField(required=False, default=20)


class SettingsSerializer(serializers.Serializer):
    """GET/PUT /settings/update/ - general, booking, payment, email, security."""
    property_name = serializers.CharField(required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    contact_info = serializers.CharField(required=False, allow_blank=True)
    cancellation_policy = serializers.JSONField(required=False)
    email_templates = serializers.JSONField(required=False)
    payment_notes = serializers.CharField(required=False, allow_blank=True)
    security_notes = serializers.CharField(required=False, allow_blank=True)


# --- Reservations (admin list/detail; Booking model alias = Reservation) ---

from apps.rooms.serializers import RoomSerializer

_ROLE_HINT_PERMISSIONS = {
    UserRole.SUPER_ADMIN.value: ["admin.*", "users.*", "reservations.*", "rooms.*", "reports.*", "settings.*"],
    UserRole.MANAGER.value: ["reservations.*", "rooms.*", "reports.read", "customers.read"],
    UserRole.RECEPTIONIST.value: ["reservations.read", "reservations.write", "rooms.read", "customers.read"],
    UserRole.MAINTENANCE.value: ["rooms.read", "maintenance.*"],
    UserRole.CUSTOMER.value: ["profile.*", "reservations.own"],
    UserRole.STAFF.value: ["reservations.read", "rooms.read"],
    UserRole.HOUSEKEEPING.value: ["rooms.read", "housekeeping.*"],
}


def _admin_booking_tax_rate():
    from django.conf import settings

    return Decimal(str(getattr(settings, "BOOKING_TAX_RATE", "0.10")))


_ADMIN_ARRIVAL_TIME_RE = re.compile(r"^\s*$|^\d{1,2}:\d{2}\s*$")


class AdminReservationCreateSerializer(serializers.Serializer):
    """POST /admin/reservations/ — staff creates an on-property reservation (walk-in / phone)."""

    room_id = serializers.IntegerField()
    check_in = serializers.DateField()
    check_out = serializers.DateField()
    platform_id = serializers.IntegerField()
    guest_first_name = serializers.CharField(max_length=100)
    guest_last_name = serializers.CharField(max_length=100)
    guest_email = serializers.EmailField(required=False, allow_blank=True)
    guest_phone = serializers.CharField(max_length=24)
    guest_id_number = serializers.CharField(max_length=50)
    check_in_time = serializers.CharField(required=False, allow_blank=True, max_length=32)
    payment_method = serializers.CharField(max_length=64)
    total_payment = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, allow_null=True
    )
    actually_paid = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, allow_null=True
    )
    mark_fully_paid = serializers.BooleanField(default=False)
    confirmed = serializers.BooleanField(default=True)
    special_requests = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    guest_count = serializers.IntegerField(default=1, min_value=1, max_value=50)

    def validate_guest_first_name(self, value):
        return strip_tags((value or "").strip())

    def validate_guest_last_name(self, value):
        return strip_tags((value or "").strip())

    def validate_guest_id_number(self, value):
        v = (value or "").strip()
        if len(v) < 5:
            raise serializers.ValidationError("ID or passport must be at least 5 characters.")
        return v

    def validate_check_in_time(self, value):
        raw = (value or "").strip()
        if not raw:
            return ""
        if not _ADMIN_ARRIVAL_TIME_RE.match(raw):
            raise serializers.ValidationError("Use HH:MM (e.g. 14:30).")
        return raw

    def validate_guest_phone(self, value):
        raw = (value or "").strip()
        if not raw:
            raise serializers.ValidationError("Phone is required.")
        normalized = normalize_phone_for_storage(raw, None)
        if not normalized:
            raise serializers.ValidationError(
                "Enter a valid international number with country code (e.g. +201234567890)."
            )
        return normalized

    def validate(self, attrs):
        attrs["guest_email"] = (attrs.get("guest_email") or "").strip().lower()
        email = attrs["guest_email"]
        if email:
            User = get_user_model()
            existing = User.objects.filter(email__iexact=email).first()
            if existing and existing.role != UserRole.CUSTOMER.value:
                raise serializers.ValidationError(
                    {
                        "guest_email": "This email belongs to a staff account; use another email or leave blank."
                    }
                )

        if attrs["check_out"] <= attrs["check_in"]:
            raise serializers.ValidationError({"check_out": "Must be after check_in."})

        try:
            room = Room.objects.select_related("room_status").get(pk=attrs["room_id"])
        except Room.DoesNotExist as exc:
            raise serializers.ValidationError({"room_id": "Room not found."}) from exc
        attrs["room"] = room

        if (room.status or "").lower() != "available" or not room.is_available:
            raise serializers.ValidationError({"room_id": "Room is not available for booking."})

        try:
            platform = Platform.objects.get(pk=attrs["platform_id"])
        except Platform.DoesNotExist as exc:
            raise serializers.ValidationError({"platform_id": "Platform / source not found."}) from exc
        attrs["platform"] = platform

        if attrs["guest_count"] > room.capacity:
            raise serializers.ValidationError(
                {"guest_count": f"Room allows at most {room.capacity} guests."}
            )

        if not room.is_available_for(attrs["check_in"], attrs["check_out"]):
            raise serializers.ValidationError(
                {"room_id": "Room is not available for the selected dates."}
            )

        nights = (attrs["check_out"] - attrs["check_in"]).days
        if nights < 1:
            raise serializers.ValidationError({"check_out": "Must be at least one night after check-in."})
        raw_price = getattr(room, "websites_price_per_night", None)
        if raw_price is None:
            raise serializers.ValidationError(
                {"room_id": "This room has no nightly rate. Set websites_price_per_night before booking."}
            )
        pp = Decimal(str(raw_price))
        base = pp * nights
        computed_total = (base + base * _admin_booking_tax_rate()).quantize(Decimal("0.01"))
        total_in = attrs.get("total_payment")
        total_payment = computed_total if total_in is None else total_in
        if total_payment < 0:
            raise serializers.ValidationError({"total_payment": "Must be >= 0."})

        actually_in = attrs.get("actually_paid")
        mark_fully_paid = attrs.get("mark_fully_paid", False)
        if actually_in is not None:
            actually_paid = actually_in
        elif mark_fully_paid:
            actually_paid = total_payment
        else:
            actually_paid = Decimal("0")

        if actually_paid < 0 or actually_paid > total_payment:
            raise serializers.ValidationError(
                {"actually_paid": "Must be between 0 and total_payment."}
            )

        attrs["_resolved_total_payment"] = total_payment
        attrs["_resolved_actually_paid"] = actually_paid
        return attrs

    def create(self, validated_data):
        request = self.context.get("request")
        room = validated_data.pop("room")
        platform = validated_data.pop("platform")
        check_in = validated_data["check_in"]
        check_out = validated_data["check_out"]
        guest_first_name = validated_data.pop("guest_first_name")
        guest_last_name = validated_data.pop("guest_last_name")
        guest_email = (validated_data.pop("guest_email", "") or "").strip().lower()
        guest_phone = validated_data.pop("guest_phone")
        guest_id_number = validated_data.pop("guest_id_number")
        check_in_time = (validated_data.pop("check_in_time", "") or "").strip()
        payment_method = (validated_data.pop("payment_method") or "").strip()
        total_payment = validated_data.pop("_resolved_total_payment")
        actually_paid = validated_data.pop("_resolved_actually_paid")
        validated_data.pop("mark_fully_paid", None)
        confirmed = validated_data.pop("confirmed", True)
        special_requests = (validated_data.pop("special_requests", "") or "").strip()
        validated_data.pop("guest_count", None)
        validated_data.pop("room_id", None)
        validated_data.pop("platform_id", None)
        validated_data.pop("total_payment", None)
        validated_data.pop("actually_paid", None)

        User = get_user_model()
        user = None
        if guest_email:
            existing = User.objects.filter(email__iexact=guest_email).first()
            if existing:
                user = existing
                if guest_phone and not (getattr(existing, "phone", None) or "").strip():
                    existing.phone = guest_phone[:20]
                    existing.save(update_fields=["phone"])
            else:
                base_username = guest_email.split("@")[0][:150]
                uname = base_username
                n = 0
                while User.objects.filter(username__iexact=uname).exists():
                    n += 1
                    uname = f"{base_username[:140]}_{n}"
                user = User.objects.create_user(
                    username=uname,
                    email=guest_email,
                    password=None,
                    first_name=guest_first_name,
                    last_name=guest_last_name,
                    phone=guest_phone or "",
                    role=UserRole.CUSTOMER,
                )

        staff_label = ""
        if request and request.user and request.user.is_authenticated:
            u = request.user
            staff_label = (u.get_full_name() or "").strip() or getattr(u, "email", "") or str(u.pk)

        reservation = Booking.objects.create(
            user=user,
            room=room,
            platform=platform,
            check_in=check_in,
            check_out=check_out,
            total_payment=total_payment,
            actually_paid=actually_paid,
            confirmed=bool(confirmed),
            confirmation_date=timezone.now() if confirmed else None,
            confirmed_by=(staff_label[:100] if confirmed and staff_label else None) or None,
            notes=special_requests or None,
        )

        reservation.guest_email = guest_email or None
        reservation.guest_phone = guest_phone
        reservation.guest_id_number = guest_id_number
        reservation.guest_first_name = guest_first_name or None
        reservation.guest_last_name = guest_last_name or None
        reservation.newsletter_subscribed = False
        reservation.is_guest_booking = user is None

        text, meta = _split_guest_notes(reservation.notes)
        if payment_method:
            meta["manual_payment_method"] = payment_method
        if check_in_time:
            meta["arrival_time"] = check_in_time
        reservation.notes = _merge_guest_notes(text, meta)
        reservation.save(update_fields=["notes"])

        return reservation


class AdminReservationUpdateSerializer(serializers.Serializer):
    """PATCH /admin/reservations/{id}/ — update guest, stay, room, amounts (not when canceled)."""

    room_id = serializers.IntegerField(required=False)
    platform_id = serializers.IntegerField(required=False)
    check_in = serializers.DateField(required=False)
    check_out = serializers.DateField(required=False)
    guest_first_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    guest_last_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    guest_email = serializers.EmailField(required=False, allow_blank=True)
    guest_phone = serializers.CharField(max_length=24, required=False, allow_blank=True)
    guest_id_number = serializers.CharField(max_length=50, required=False, allow_blank=True)
    guest_count = serializers.IntegerField(required=False, min_value=1, max_value=50)
    total_payment = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    actually_paid = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    payment_method = serializers.CharField(max_length=64, required=False, allow_blank=True)
    check_in_time = serializers.CharField(required=False, allow_blank=True, max_length=32)
    special_requests = serializers.CharField(required=False, allow_blank=True, max_length=4000)

    def validate_guest_first_name(self, value):
        return strip_tags((value or "").strip())

    def validate_guest_last_name(self, value):
        return strip_tags((value or "").strip())

    def validate_guest_id_number(self, value):
        v = (value or "").strip()
        if not v:
            return ""
        if len(v) < 5:
            raise serializers.ValidationError("ID or passport must be at least 5 characters.")
        return v

    def validate_check_in_time(self, value):
        raw = (value or "").strip()
        if not raw:
            return ""
        if not _ADMIN_ARRIVAL_TIME_RE.match(raw):
            raise serializers.ValidationError("Use HH:MM (e.g. 14:30).")
        return raw

    def validate_guest_phone(self, value):
        raw = (value or "").strip()
        if not raw:
            return ""
        normalized = normalize_phone_for_storage(raw, None)
        if not normalized:
            raise serializers.ValidationError(
                "Enter a valid international number with country code (e.g. +201234567890)."
            )
        return normalized

    def validate(self, attrs):
        instance = self.instance
        if instance.canceled:
            raise serializers.ValidationError("Cannot edit a canceled reservation.")

        merged_in = attrs.get("check_in", instance.check_in)
        merged_out = attrs.get("check_out", instance.check_out)
        if merged_out <= merged_in:
            raise serializers.ValidationError({"check_out": "Must be after check_in."})

        room_id = attrs.get("room_id", instance.room_id)
        try:
            room = Room.objects.select_related("room_status").get(pk=room_id)
        except Room.DoesNotExist as exc:
            raise serializers.ValidationError({"room_id": "Room not found."}) from exc

        if (room.status or "").lower() != "available" or not room.is_available:
            raise serializers.ValidationError({"room_id": "Room is not available for booking."})

        nights = (merged_out - merged_in).days
        if nights < 1:
            raise serializers.ValidationError({"check_out": "Must be at least one night after check-in."})

        gc = attrs.get("guest_count")
        if gc is not None and gc > room.capacity:
            raise serializers.ValidationError({"guest_count": f"Room allows at most {room.capacity} guests."})

        if not room.is_available_for(merged_in, merged_out, exclude_reservation_id=instance.pk):
            raise serializers.ValidationError({"room_id": "Room is not available for the selected dates."})

        plat_id = attrs.get("platform_id", instance.platform_id)
        if plat_id is None:
            raise serializers.ValidationError({"platform_id": "Platform is required."})
        try:
            platform = Platform.objects.get(pk=plat_id)
        except Platform.DoesNotExist as exc:
            raise serializers.ValidationError({"platform_id": "Platform / source not found."}) from exc

        attrs["_room"] = room
        attrs["_platform"] = platform
        attrs["_merged_check_in"] = merged_in
        attrs["_merged_check_out"] = merged_out

        if "guest_email" in attrs:
            attrs["guest_email"] = (attrs.get("guest_email") or "").strip().lower()
            email = attrs["guest_email"]
            if email:
                User = get_user_model()
                existing = User.objects.filter(email__iexact=email).first()
                if existing and existing.role != UserRole.CUSTOMER.value:
                    raise serializers.ValidationError(
                        {"guest_email": "This email belongs to a staff account; use another email or leave blank."}
                    )

        cur_tp = instance.total_payment
        cur_ap = instance.actually_paid
        tp = attrs["total_payment"] if "total_payment" in attrs else cur_tp
        ap = attrs["actually_paid"] if "actually_paid" in attrs else cur_ap
        if tp < 0:
            raise serializers.ValidationError({"total_payment": "Must be >= 0."})
        if ap < 0 or ap > tp:
            raise serializers.ValidationError({"actually_paid": "Must be between 0 and total_payment."})
        attrs["_resolved_total"] = tp
        attrs["_resolved_paid"] = ap

        return attrs

    def update(self, instance, validated_data):
        room = validated_data.pop("_room")
        platform = validated_data.pop("_platform")
        merged_in = validated_data.pop("_merged_check_in")
        merged_out = validated_data.pop("_merged_check_out")
        total_payment = validated_data.pop("_resolved_total")
        actually_paid = validated_data.pop("_resolved_paid")

        guest_first_name = validated_data.pop("guest_first_name", None)
        guest_last_name = validated_data.pop("guest_last_name", None)
        guest_email = validated_data.pop("guest_email", None)
        guest_phone = validated_data.pop("guest_phone", None)
        guest_id_number = validated_data.pop("guest_id_number", None)
        guest_count = validated_data.pop("guest_count", None)
        payment_method = validated_data.pop("payment_method", None)
        check_in_time = validated_data.pop("check_in_time", None)
        special_requests = validated_data.pop("special_requests", None)
        validated_data.pop("room_id", None)
        validated_data.pop("platform_id", None)
        validated_data.pop("check_in", None)
        validated_data.pop("check_out", None)
        validated_data.pop("total_payment", None)
        validated_data.pop("actually_paid", None)

        incoming = getattr(self, "initial_data", {}) or {}
        if not isinstance(incoming, dict):
            incoming = {}

        User = get_user_model()
        user = instance.user

        if "guest_email" in incoming:
            target_email = (guest_email or "").strip().lower() if guest_email is not None else ""
            if target_email:
                existing = User.objects.filter(email__iexact=target_email).first()
                if existing:
                    user = existing
                    fn = guest_first_name if guest_first_name is not None else (instance.guest_first_name or "")
                    ln = guest_last_name if guest_last_name is not None else (instance.guest_last_name or "")
                    existing.first_name = (fn or existing.first_name or "")[:100]
                    existing.last_name = (ln or existing.last_name or "")[:100]
                    ph = guest_phone if guest_phone is not None else None
                    if ph:
                        existing.phone = ph[:20]
                    existing.save()
                else:
                    base_username = target_email.split("@")[0][:150]
                    uname = base_username
                    n = 0
                    while User.objects.filter(username__iexact=uname).exists():
                        n += 1
                        uname = f"{base_username[:140]}_{n}"
                    fn = guest_first_name if guest_first_name is not None else (instance.guest_first_name or "")
                    ln = guest_last_name if guest_last_name is not None else (instance.guest_last_name or "")
                    ph_raw = guest_phone if guest_phone is not None else (instance.guest_phone or "")
                    ph = normalize_phone_for_storage(ph_raw, None) if ph_raw else ""
                    user = User.objects.create_user(
                        username=uname,
                        email=target_email,
                        password=None,
                        first_name=(fn or "")[:100],
                        last_name=(ln or "")[:100],
                        phone=(ph or "")[:20],
                        role=UserRole.CUSTOMER,
                    )
            else:
                user = None

        instance.user = user
        instance.room = room
        instance.platform = platform
        instance.check_in = merged_in
        instance.check_out = merged_out
        instance.total_payment = total_payment
        instance.actually_paid = actually_paid

        if guest_first_name is not None:
            instance.guest_first_name = guest_first_name or None
        if guest_last_name is not None:
            instance.guest_last_name = guest_last_name or None
        if guest_email is not None:
            instance.guest_email = (guest_email or "").strip().lower() or None
        if guest_phone is not None:
            instance.guest_phone = guest_phone or None
        if guest_id_number is not None:
            instance.guest_id_number = guest_id_number or None

        text_part, meta = _split_guest_notes(instance.notes)
        if special_requests is not None:
            text_part = special_requests.strip()
        if guest_count is not None:
            meta["guest_count"] = guest_count
        pm = (payment_method or "").strip() if payment_method is not None else None
        if pm:
            meta["manual_payment_method"] = pm
        elif "payment_method" in incoming and not pm:
            meta.pop("manual_payment_method", None)
        ct = (check_in_time or "").strip() if check_in_time is not None else None
        if ct:
            meta["arrival_time"] = ct
        elif "check_in_time" in incoming and not ct:
            meta.pop("arrival_time", None)

        instance.notes = _merge_guest_notes(text_part, meta)
        instance.is_guest_booking = user is None
        instance.save()
        return instance


class AdminReservationCreateResponseSerializer(serializers.ModelSerializer):
    """
    POST /admin/reservations/ response shape — no nested RoomSerializer.
    Nested room payloads (images/building) caused intermittent 500s on some DBs/clients.
    """

    booking_reference = serializers.ReadOnlyField()
    reservation_reference = serializers.SerializerMethodField()
    guest_email = serializers.CharField(read_only=True)
    guest_phone = serializers.CharField(read_only=True)
    guest_id_number = serializers.CharField(read_only=True)
    guest_first_name = serializers.CharField(read_only=True)
    guest_last_name = serializers.CharField(read_only=True)
    room_number = serializers.CharField(source="room.room_number", read_only=True)
    booking_status = serializers.SerializerMethodField()
    reservation_status = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    manual_payment_method = serializers.SerializerMethodField()
    arrival_time = serializers.SerializerMethodField()

    def get_reservation_reference(self, obj):
        return obj.booking_reference

    def get_booking_status(self, obj):
        v = obj.booking_status
        return getattr(v, "value", v)

    def get_reservation_status(self, obj):
        return self.get_booking_status(obj)

    def get_payment_status(self, obj):
        v = obj.payment_status
        return getattr(v, "value", v)

    def _guest_meta(self, obj):
        return obj._guest_meta()

    def get_manual_payment_method(self, obj):
        return self._guest_meta(obj).get("manual_payment_method") or None

    def get_arrival_time(self, obj):
        return self._guest_meta(obj).get("arrival_time") or None

    class Meta:
        model = Booking
        fields = [
            "id",
            "user_id",
            "room_id",
            "room_number",
            "platform_id",
            "check_in",
            "check_out",
            "total_payment",
            "actually_paid",
            "confirmed",
            "confirmation_date",
            "confirmed_by",
            "booking_reference",
            "reservation_reference",
            "booking_status",
            "reservation_status",
            "payment_status",
            "guest_email",
            "guest_phone",
            "guest_id_number",
            "guest_first_name",
            "guest_last_name",
            "manual_payment_method",
            "arrival_time",
        ]


class AdminReservationReadSerializer(serializers.ModelSerializer):
    """Full reservation row + nested room + computed labels for admin UI."""

    cancelation_reason = serializers.SerializerMethodField()
    guest_email = serializers.CharField(read_only=True)
    guest_phone = serializers.CharField(read_only=True)
    guest_id_number = serializers.CharField(read_only=True)
    guest_first_name = serializers.CharField(read_only=True)
    guest_last_name = serializers.CharField(read_only=True)
    newsletter_subscribed = serializers.BooleanField(read_only=True)
    is_guest_booking = serializers.BooleanField(read_only=True)

    # RoomSerializer avoids RoomListSerializer extras (nested + ListSerializer) that can trip DRF 3.15+.
    room = RoomSerializer(read_only=True)
    booking_reference = serializers.ReadOnlyField()
    reservation_reference = serializers.SerializerMethodField()
    check_in_date = serializers.DateField(source="check_in", read_only=True)
    check_out_date = serializers.DateField(source="check_out", read_only=True)
    total_price = serializers.DecimalField(max_digits=12, decimal_places=2, source="total_payment", read_only=True)
    booking_status = serializers.SerializerMethodField()
    reservation_status = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    user = serializers.SerializerMethodField()
    ota_extranet_url = serializers.SerializerMethodField()
    ota_property_name = serializers.SerializerMethodField()
    ota_room_label = serializers.SerializerMethodField()
    # From guest-notes meta (Booking.com ingest)
    ota_meal_plan = serializers.SerializerMethodField()
    ota_price_currency = serializers.SerializerMethodField()
    ota_commission_formatted = serializers.SerializerMethodField()
    ota_synced_at = serializers.SerializerMethodField()
    ota_charges = serializers.SerializerMethodField()
    ota_adults = serializers.SerializerMethodField()
    ota_children = serializers.SerializerMethodField()
    ota_book_date = serializers.SerializerMethodField()
    ota_length_of_stay = serializers.SerializerMethodField()
    ota_guest_country = serializers.SerializerMethodField()
    ota_guest_address = serializers.SerializerMethodField()
    ota_total_price_formatted = serializers.SerializerMethodField()
    ota_booking_number_meta = serializers.SerializerMethodField()
    ota_booked_by = serializers.SerializerMethodField()
    ota_import_payment_status = serializers.SerializerMethodField()
    ota_import_payment_method = serializers.SerializerMethodField()
    ota_import_remarks = serializers.SerializerMethodField()
    ota_travel_purpose = serializers.SerializerMethodField()
    ota_device = serializers.SerializerMethodField()
    ota_persons = serializers.SerializerMethodField()
    ota_children_ages = serializers.SerializerMethodField()
    ota_commission_percent = serializers.SerializerMethodField()
    ota_commission_amount = serializers.SerializerMethodField()
    manual_payment_method = serializers.SerializerMethodField()
    arrival_time = serializers.SerializerMethodField()
    special_requests = serializers.SerializerMethodField()
    guest_count = serializers.SerializerMethodField()

    def _ota_notes_meta(self, obj):
        return obj._guest_meta()

    def get_ota_extranet_url(self, obj):
        return getattr(obj, "ota_extranet_url", None)

    def get_ota_property_name(self, obj):
        return getattr(obj, "ota_property_name", None)

    def get_ota_room_label(self, obj):
        return getattr(obj, "ota_room_label", None)

    def get_ota_meal_plan(self, obj):
        return self._ota_notes_meta(obj).get("ota_meal_plan") or None

    def get_ota_price_currency(self, obj):
        return self._ota_notes_meta(obj).get("ota_currency") or None

    def get_ota_commission_formatted(self, obj):
        return self._ota_notes_meta(obj).get("ota_commission_formatted") or None

    def get_ota_synced_at(self, obj):
        return self._ota_notes_meta(obj).get("ota_synced_at") or None

    def get_ota_charges(self, obj):
        raw = self._ota_notes_meta(obj).get("ota_charges_json")
        if raw is None:
            return None
        if isinstance(raw, (dict, list)):
            return raw
        if isinstance(raw, str) and not raw.strip():
            return None
        if not isinstance(raw, str):
            return None
        try:
            return json.loads(raw)
        except (TypeError, ValueError):
            return None

    def get_ota_adults(self, obj):
        return self._ota_notes_meta(obj).get("ota_adults") or None

    def get_ota_children(self, obj):
        return self._ota_notes_meta(obj).get("ota_children") or None

    def get_ota_book_date(self, obj):
        return self._ota_notes_meta(obj).get("ota_book_date") or None

    def get_ota_length_of_stay(self, obj):
        return self._ota_notes_meta(obj).get("ota_length_of_stay") or None

    def get_ota_guest_country(self, obj):
        return self._ota_notes_meta(obj).get("ota_guest_country") or None

    def get_ota_guest_address(self, obj):
        return self._ota_notes_meta(obj).get("ota_guest_address") or None

    def get_ota_total_price_formatted(self, obj):
        return self._ota_notes_meta(obj).get("ota_total_price_formatted") or None

    def get_ota_booking_number_meta(self, obj):
        return self._ota_notes_meta(obj).get("ota_booking_number") or None

    def get_ota_booked_by(self, obj):
        return self._ota_notes_meta(obj).get("ota_booked_by") or None

    def get_ota_import_payment_status(self, obj):
        return self._ota_notes_meta(obj).get("ota_payment_status") or None

    def get_ota_import_payment_method(self, obj):
        return self._ota_notes_meta(obj).get("ota_payment_method") or None

    def get_ota_import_remarks(self, obj):
        return self._ota_notes_meta(obj).get("ota_remarks") or None

    def get_ota_travel_purpose(self, obj):
        return self._ota_notes_meta(obj).get("ota_travel_purpose") or None

    def get_ota_device(self, obj):
        return self._ota_notes_meta(obj).get("ota_device") or None

    def get_ota_persons(self, obj):
        return self._ota_notes_meta(obj).get("ota_persons") or None

    def get_ota_children_ages(self, obj):
        return self._ota_notes_meta(obj).get("ota_children_ages") or None

    def get_ota_commission_percent(self, obj):
        return self._ota_notes_meta(obj).get("ota_commission_percent") or None

    def get_ota_commission_amount(self, obj):
        return self._ota_notes_meta(obj).get("ota_commission_amount") or None

    def get_manual_payment_method(self, obj):
        return self._ota_notes_meta(obj).get("manual_payment_method") or None

    def get_arrival_time(self, obj):
        return self._ota_notes_meta(obj).get("arrival_time") or None

    def get_special_requests(self, obj):
        text, _ = _split_guest_notes(obj.notes or "")
        return (text or "").strip() or None

    def get_guest_count(self, obj):
        _, meta = _split_guest_notes(obj.notes or "")
        raw = meta.get("guest_count")
        if raw is None:
            return 1
        try:
            n = int(raw)
            return max(1, min(50, n))
        except (TypeError, ValueError):
            return 1

    def get_booking_status(self, obj):
        v = obj.booking_status
        return getattr(v, "value", v)

    def get_reservation_reference(self, obj):
        return obj.booking_reference

    def get_reservation_status(self, obj):
        return self.get_booking_status(obj)

    def get_payment_status(self, obj):
        v = obj.payment_status
        return getattr(v, "value", v)

    def get_user(self, obj):
        u = getattr(obj, "user", None)
        if not u:
            return None
        return {
            "id": u.id,
            "email": u.email or "",
            "first_name": u.first_name or "",
            "middle_name": getattr(u, "middle_name", None) or "",
            "last_name": u.last_name or "",
            "phone": getattr(u, "phone", None) or getattr(u, "mobile", None) or "",
            "nationality": getattr(u, "nationality", None) or "",
            "is_verified": bool(getattr(u, "is_verified", False)),
            "auth_provider": getattr(u, "auth_provider", None) or "",
        }

    def get_cancelation_reason(self, obj):
        if obj.cancelation_note:
            return obj.cancelation_note
        cr_id = getattr(obj, "cancelation_reason_id", None)
        if cr_id:
            cr = getattr(obj, "cancelation_reason", None)
            if cr is not None:
                return cr.reason
        return ""

    class Meta:
        model = Booking
        fields = [
            "id",
            "user_id",
            "room_id",
            "platform_id",
            "check_in",
            "check_out",
            "total_payment",
            "actually_paid",
            "confirmed",
            "confirmation_date",
            "confirmed_by",
            "canceled",
            "cancelation_date",
            "canceled_by",
            "cancelation_reason",
            "cancelation_policy_rate",
            "hold",
            "holding_date",
            "held_by",
            "guest_email",
            "guest_phone",
            "guest_id_number",
            "guest_first_name",
            "guest_last_name",
            "newsletter_subscribed",
            "is_guest_booking",
            "room",
            "booking_reference",
            "reservation_reference",
            "check_in_date",
            "check_out_date",
            "total_price",
            "booking_status",
            "reservation_status",
            "payment_status",
            "user",
            "ota_source",
            "ota_reservation_id",
            "ota_extranet_url",
            "ota_property_name",
            "ota_room_label",
            "ota_meal_plan",
            "ota_price_currency",
            "ota_commission_formatted",
            "ota_synced_at",
            "ota_charges",
            "ota_adults",
            "ota_children",
            "ota_book_date",
            "ota_length_of_stay",
            "ota_guest_country",
            "ota_guest_address",
            "ota_total_price_formatted",
            "ota_booking_number_meta",
            "ota_booked_by",
            "ota_import_payment_status",
            "ota_import_payment_method",
            "ota_import_remarks",
            "ota_travel_purpose",
            "ota_device",
            "ota_persons",
            "ota_children_ages",
            "ota_commission_percent",
            "ota_commission_amount",
            "manual_payment_method",
            "arrival_time",
            "special_requests",
            "guest_count",
            "creation_date",
        ]
        read_only_fields = fields


class AdminOtaRoomMappingSerializer(serializers.ModelSerializer):
    """Admin CRUD for ``ota_room_mappings`` (Booking.com unit type → physical room)."""

    room_number = serializers.CharField(source="room.room_number", read_only=True)
    platform_name = serializers.CharField(source="platform.name", read_only=True)

    class Meta:
        model = OtaRoomMapping
        fields = ["id", "platform", "platform_name", "match_substring", "room", "room_number", "priority"]
        read_only_fields = ["id", "platform_name", "room_number"]


class UserTypeAdminSerializer(serializers.ModelSerializer):
    """User type CRUD; permissions are app-level hints (not stored in DB)."""

    is_system = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()
    user_count = serializers.SerializerMethodField()

    class Meta:
        model = UserType
        fields = ["id", "type", "is_system", "permissions", "user_count"]
        read_only_fields = ["id", "is_system", "permissions", "user_count"]

    def get_is_system(self, obj):
        return obj.type in {r.value for r in UserRole}

    def get_permissions(self, obj):
        return _ROLE_HINT_PERMISSIONS.get(obj.type, ["reservations.read"])

    def get_user_count(self, obj):
        return obj.users.count()

    def validate_type(self, value):
        v = (value or "").strip()
        if len(v) < 2:
            raise serializers.ValidationError("Type must be at least 2 characters.")
        if len(v) > 50:
            raise serializers.ValidationError("Type must be at most 50 characters.")
        return v.lower().replace(" ", "_")


class ProductAnnouncementBroadcastSerializer(serializers.Serializer):
    """POST /api/admin/communications/product-announcement/ — opt-in customers only."""

    subject = serializers.CharField(max_length=200)
    headline = serializers.CharField(max_length=200, required=False, allow_blank=True)
    message = serializers.CharField(max_length=8000)
