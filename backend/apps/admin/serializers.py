"""
Admin dashboard serializers - stats, trends, reports, settings.
"""
from rest_framework import serializers
from decimal import Decimal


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
    """PUT /bookings/{id}/status/."""
    booking_status = serializers.ChoiceField(
        choices=["confirmed", "cancelled", "completed"],
        required=True,
    )


class RoomStatusUpdateSerializer(serializers.Serializer):
    """PUT /rooms/{id}/status/ - toggle availability."""
    status = serializers.ChoiceField(
        choices=["available", "booked", "maintenance"],
        required=True,
    )


class BulkRoomUpdateSerializer(serializers.Serializer):
    """POST /rooms/bulk-update/ - bulk operations."""
    room_ids = serializers.ListField(
        child=serializers.UUIDField(),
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


class EmployeeListSerializer(serializers.Serializer):
    """Admin employee list."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    email = serializers.EmailField(read_only=True)
    username = serializers.CharField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    phone = serializers.CharField(read_only=True)
    role = serializers.CharField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    date_joined = serializers.DateTimeField(read_only=True)


class EmployeeCreateUpdateSerializer(serializers.Serializer):
    """POST /employees/ (create) and PUT/PATCH /employees/{id}/ (update)."""
    email = serializers.EmailField(required=True)
    first_name = serializers.CharField(required=False, allow_blank=True, default="")
    last_name = serializers.CharField(required=False, allow_blank=True, default="")
    phone = serializers.CharField(required=False, allow_blank=True, default="")
    password = serializers.CharField(required=False, allow_blank=True, write_only=True)
    role = serializers.ChoiceField(
        choices=["super_admin", "manager", "receptionist", "maintenance"],
        required=True,
    )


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
        choices=["revenue", "occupancy", "customers", "bookings"],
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
    id = serializers.UUIDField(source="uuid", read_only=True)
    email = serializers.EmailField(read_only=True)
    username = serializers.CharField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    phone = serializers.CharField(read_only=True)
    role = serializers.CharField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    is_verified = serializers.BooleanField(read_only=True)
    date_joined = serializers.DateTimeField(read_only=True)


class CustomerDetailSerializer(serializers.Serializer):
    """Admin customer detail with booking history (built in view)."""
    id = serializers.UUIDField(source="uuid", read_only=True)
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
