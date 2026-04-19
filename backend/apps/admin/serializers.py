"""
Admin dashboard serializers - stats, trends, reports, settings.
"""
import json
from decimal import Decimal

from rest_framework import serializers

from apps.accounts.models import UserRole, UserType
from apps.accounts.phone_normalizer import normalize_phone_for_storage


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
        choices=["set_available", "set_maintenance", "set_booked"],
        required=True,
    )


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

from apps.bookings.models import Booking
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
        if not raw:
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
            "last_name": u.last_name or "",
            "phone": getattr(u, "phone", None) or getattr(u, "mobile", None) or "",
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
        ]
        read_only_fields = fields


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
