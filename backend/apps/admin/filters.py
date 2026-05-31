"""
Admin dashboard filters - reservations, rooms, customers.
"""
from django.db.models import CharField, F, Q
from django.db.models.functions import Cast
from django_filters import rest_framework as rf
from django_filters import BaseInFilter, NumberFilter, CharFilter

from apps.bookings.models import Booking, PaymentStatus, RoomPlatform
from apps.rooms.models import Amenity, Building, Floor, Room, RoomType
from apps.accounts.models import User


class NumberInFilter(BaseInFilter, NumberFilter):
    pass


class CharInFilter(BaseInFilter, CharFilter):
    pass


class AdminBookingFilter(rf.FilterSet):
    """Filters for reservation list (legacy param booking_status + reservation_status)."""

    booking_status = rf.CharFilter(method="filter_status_alias")
    reservation_status = rf.CharFilter(method="filter_reservation_status")
    payment_status = rf.CharFilter(method="filter_payment_status")
    ota_source = rf.CharFilter(method="filter_ota_source")
    has_ota = rf.BooleanFilter(method="filter_has_ota")
    room_id = rf.NumberFilter(field_name="room_id")
    check_in_from = rf.DateFilter(field_name="check_in", lookup_expr="gte")
    check_in_to = rf.DateFilter(field_name="check_in", lookup_expr="lte")
    check_out_from = rf.DateFilter(field_name="check_out", lookup_expr="gte")
    check_out_to = rf.DateFilter(field_name="check_out", lookup_expr="lte")
    search = rf.CharFilter(method="filter_search")

    class Meta:
        model = Booking
        fields = ["room_id"]

    def filter_status_alias(self, qs, name, value):
        return self._apply_reservation_status(qs, value)

    def filter_reservation_status(self, qs, name, value):
        return self._apply_reservation_status(qs, value)

    def _apply_reservation_status(self, qs, value):
        if not value:
            return qs
        v = value.strip().lower()
        if v in ("all", "any"):
            return qs
        from django.utils import timezone

        today = timezone.now().date()
        if v in ("confirmed",):
            return qs.filter(confirmed=True, canceled=False)
        if v in ("cancelled", "canceled"):
            return qs.filter(canceled=True)
        if v in ("completed",):
            return qs.filter(confirmed=True, canceled=False, check_out__lt=today)
        if v in ("hold", "on_hold"):
            return qs.filter(hold=True, canceled=False)
        if v in ("pending",):
            return qs.filter(confirmed=False, canceled=False, hold=False)
        return qs

    def filter_payment_status(self, qs, name, value):
        if not value:
            return qs
        v = value.strip().lower()
        if v == PaymentStatus.PAID:
            return qs.filter(canceled=False).filter(actually_paid__gte=F("total_payment"))
        if v == PaymentStatus.PENDING:
            return qs.filter(canceled=False).exclude(actually_paid__gte=F("total_payment"))
        if v == PaymentStatus.REFUNDED:
            return qs.filter(canceled=True)
        return qs

    def filter_ota_source(self, qs, name, value):
        if not value:
            return qs
        v = value.strip().lower()
        if v in ("all", "any"):
            return qs
        if v == "direct":
            return qs.filter(Q(ota_source__isnull=True) | Q(ota_source=""))
        return qs.filter(ota_source__iexact=v)

    def filter_has_ota(self, qs, name, value):
        if value is not True:
            return qs
        return qs.exclude(Q(ota_source__isnull=True) | Q(ota_source=""))

    def filter_search(self, qs, name, value):
        """
        Single-pass search across reservation, user, room, platform, notes (guest JSON), and dates.
        Uses icontains so any substring (e.g. one letter, part of phone, email, passport in notes) matches.
        """
        if not value:
            return qs
        v = value.strip()
        if not v:
            return qs

        # Exact reference: RES-00005171 → id 5171
        if v.upper().startswith("RES-"):
            tail = v.split("-", 1)[-1].strip()
            digits = tail.lstrip("0") or "0"
            if digits.isdigit():
                try:
                    return qs.filter(id=int(digits))
                except (ValueError, OverflowError):
                    pass

        qs = qs.annotate(
            _search_id_text=Cast("id", output_field=CharField(max_length=32)),
            _search_check_in_text=Cast("check_in", output_field=CharField(max_length=32)),
            _search_check_out_text=Cast("check_out", output_field=CharField(max_length=32)),
        )

        return qs.filter(
            Q(user__email__icontains=v)
            | Q(user__username__icontains=v)
            | Q(user__first_name__icontains=v)
            | Q(user__last_name__icontains=v)
            | Q(user__phone__icontains=v)
            | Q(ota_source__icontains=v)
            | Q(ota_reservation_id__icontains=v)
            | Q(notes__icontains=v)
            | Q(room__room_number__icontains=v)
            | Q(room__room_name__icontains=v)
            | Q(room__room_type__type__icontains=v)
            | Q(platform__name__icontains=v)
            | Q(confirmed_by__icontains=v)
            | Q(held_by__icontains=v)
            | Q(canceled_by__icontains=v)
            | Q(_search_id_text__icontains=v)
            | Q(_search_check_in_text__icontains=v)
            | Q(_search_check_out_text__icontains=v)
        ).distinct()


class AdminRoomTypeFilter(rf.FilterSet):
    price_min = rf.NumberFilter(field_name="default_price_usd", lookup_expr="gte")
    price_max = rf.NumberFilter(field_name="default_price_usd", lookup_expr="lte")

    class Meta:
        model = RoomType
        fields = ["price_min", "price_max"]


class AdminAmenityFilter(rf.FilterSet):
    is_active = rf.BooleanFilter(field_name="is_active")

    class Meta:
        model = Amenity
        fields = ["is_active"]


class AdminBuildingFilter(rf.FilterSet):
    class Meta:
        model = Building
        fields = []


class AdminFloorFilter(rf.FilterSet):
    building = rf.NumberFilter(field_name="building_id")
    is_active = rf.BooleanFilter(field_name="is_active")

    class Meta:
        model = Floor
        fields = ["building", "is_active"]


class AdminRoomFilter(rf.FilterSet):
    """Room no longer has a DB column `status`; use room_status FK."""

    status = CharInFilter(field_name="room_status__status", lookup_expr="in")
    room_type = NumberInFilter(field_name="room_type_id", lookup_expr="in")
    floor_number = rf.NumberFilter(field_name="floor_number")
    is_available = rf.BooleanFilter(field_name="is_available")
    building = rf.NumberFilter(field_name="building_id")
    price_min = rf.NumberFilter(field_name="websites_price_per_night", lookup_expr="gte")
    price_max = rf.NumberFilter(field_name="websites_price_per_night", lookup_expr="lte")
    min_price = rf.NumberFilter(field_name="websites_price_per_night", lookup_expr="gte")
    max_price = rf.NumberFilter(field_name="websites_price_per_night", lookup_expr="lte")
    capacity_min = rf.NumberFilter(field_name="capacity", lookup_expr="gte")

    class Meta:
        model = Room
        fields = [
            "status",
            "room_type",
            "floor_number",
            "is_available",
            "building",
            "price_min",
            "price_max",
            "min_price",
            "max_price",
            "capacity_min",
        ]


class AdminCustomerFilter(rf.FilterSet):
    role = rf.CharFilter(field_name="user_type__type")
    user_type_id = rf.NumberFilter(field_name="user_type_id")
    is_verified = rf.BooleanFilter(field_name="is_verified")
    # Join date uses users.created_at (same as User.date_joined property).
    joined_from = rf.DateFilter(field_name="created_at", lookup_expr="date__gte")
    joined_to = rf.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = User
        fields = ["role", "user_type_id", "is_verified", "joined_from", "joined_to"]


class AdminEmployeeFilter(rf.FilterSet):
    """user_types.type stores display labels (e.g. Super Admin), not slugs."""

    role = rf.CharFilter(method="filter_role")
    user_type_id = rf.NumberFilter(field_name="user_type_id")
    search = rf.CharFilter(method="filter_search")
    joined_from = rf.DateFilter(field_name="created_at", lookup_expr="date__gte")
    joined_to = rf.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = User
        fields = ["role", "user_type_id", "joined_from", "joined_to"]


class AdminRoomPlatformFilter(rf.FilterSet):
    room_id = rf.NumberFilter(field_name="room_id")
    platform_id = rf.NumberFilter(field_name="platform_id")

    class Meta:
        model = RoomPlatform
        fields = ["room_id", "platform_id"]

    def filter_role(self, qs, name, value):
        if not value:
            return qs
        from apps.accounts.models import ROLE_SLUG_TO_DISPLAY

        slug = (value or "").strip().lower().replace(" ", "_")
        display = ROLE_SLUG_TO_DISPLAY.get(slug, value)
        return qs.filter(user_type__type=display)

    def filter_search(self, qs, name, value):
        if not value:
            return qs
        return qs.filter(
            Q(email__icontains=value)
            | Q(username__icontains=value)
            | Q(first_name__icontains=value)
            | Q(last_name__icontains=value)
            | Q(phone__icontains=value)
        )
