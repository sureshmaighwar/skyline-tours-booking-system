"""
Filters for RoomViewSet: room_type (multiple), price_min/max, availability, amenities (multiple), floor, max_occupancy.
"""
from datetime import timedelta
from django.utils.dateparse import parse_date
from django_filters import rest_framework as filters
from django_filters import BaseInFilter, NumberFilter

from .models import Room, RoomType, Amenity, RoomStatus
from apps.bookings.models import Booking, BookingStatus


class NumberInFilter(BaseInFilter, NumberFilter):
    pass


class RoomFilter(filters.FilterSet):
    # room_type: multiple selection by id (e.g. ?room_type=1&room_type=2) or by code
    room_type = NumberInFilter(field_name="room_type__id", lookup_expr="in")
    room_type_code = filters.CharFilter(field_name="room_type__code", lookup_expr="iexact")
    price_min = filters.NumberFilter(field_name="price_per_night", lookup_expr="gte")
    price_max = filters.NumberFilter(field_name="price_per_night", lookup_expr="lte")
    # Backward compatibility
    min_price = filters.NumberFilter(field_name="price_per_night", lookup_expr="gte")
    max_price = filters.NumberFilter(field_name="price_per_night", lookup_expr="lte")
    status = filters.ChoiceFilter(choices=RoomStatus.choices)
    floor_number = filters.NumberFilter(field_name="floor_number")
    max_occupancy = filters.NumberFilter(field_name="max_occupancy", lookup_expr="gte")
    amenities = NumberInFilter(field_name="amenities__id", lookup_expr="in")
    availability_date = filters.DateFilter(method="filter_availability_date")
    check_in = filters.DateFilter(method="filter_availability_range")
    check_out = filters.DateFilter(method="filter_availability_range")

    class Meta:
        model = Room
        fields = [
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
        booked_room_ids = Booking.objects.exclude(
            booking_status=BookingStatus.CANCELLED,
        ).filter(
            check_in_date__lt=check_out,
            check_out_date__gt=check_in,
        ).values_list("room_id", flat=True).distinct()
        queryset = queryset.exclude(id__in=booked_room_ids)
        return queryset.exclude(status=RoomStatus.MAINTENANCE)
