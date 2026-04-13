"""
Filters for RoomViewSet: room_type, price (websites_price_per_night), availability, floor, capacity.
"""
from datetime import timedelta
from django.utils.dateparse import parse_date
from django_filters import rest_framework as filters
from django_filters import BaseInFilter, NumberFilter

from .models import Room, RoomType
from apps.bookings.models import Booking


class NumberInFilter(BaseInFilter, NumberFilter):
    pass


class RoomFilter(filters.FilterSet):
    is_available = filters.BooleanFilter(field_name="is_available")
    room_status = filters.NumberFilter(field_name="room_status_id")
    building = filters.NumberFilter(field_name="building_id")
    room_type = NumberInFilter(field_name="room_type__id", lookup_expr="in")
    room_type_code = filters.CharFilter(field_name="room_type__type", lookup_expr="iexact")
    price_min = filters.NumberFilter(field_name="websites_price_per_night", lookup_expr="gte")
    price_max = filters.NumberFilter(field_name="websites_price_per_night", lookup_expr="lte")
    min_price = filters.NumberFilter(field_name="websites_price_per_night", lookup_expr="gte")
    max_price = filters.NumberFilter(field_name="websites_price_per_night", lookup_expr="lte")
    status = filters.CharFilter(field_name="room_status__status", lookup_expr="iexact")
    floor_number = filters.NumberFilter(field_name="floor_number")
    max_occupancy = filters.NumberFilter(field_name="capacity", lookup_expr="gte")
    amenities = NumberInFilter(method="filter_amenities_stub")
    availability_date = filters.DateFilter(method="filter_availability_date")
    check_in = filters.DateFilter(method="filter_availability_range")
    check_out = filters.DateFilter(method="filter_availability_range")

    class Meta:
        model = Room
        fields = [
            "is_available",
            "room_status",
            "building",
            "room_type",
            "room_type_code",
            "price_min",
            "price_max",
            "min_price",
            "max_price",
            "status",
            "floor_number",
            "max_occupancy",
            "amenities",
        ]

    def filter_amenities_stub(self, queryset, name, value):
        """new_schema has no amenity M2M; ignore amenity filter."""
        return queryset

    def filter_availability_date(self, queryset, name, value):
        if not value:
            return queryset
        next_day = value + timedelta(days=1)
        return self._exclude_unavailable(queryset, value, next_day)

    def filter_availability_range(self, queryset, name, value):
        check_in = parse_date(self.data.get("check_in") or "")
        check_out = parse_date(self.data.get("check_out") or "")
        if not check_in or not check_out:
            return queryset
        if check_out <= check_in:
            return queryset
        return self._exclude_unavailable(queryset, check_in, check_out)

    def _exclude_unavailable(self, queryset, check_in, check_out):
        booked_room_ids = (
            Booking.objects.exclude(canceled=True)
            .filter(
                check_in__lt=check_out,
                check_out__gt=check_in,
            )
            .values_list("room_id", flat=True)
            .distinct()
        )
        queryset = queryset.exclude(id__in=booked_room_ids)
        return queryset.exclude(room_status__status="maintenance")
