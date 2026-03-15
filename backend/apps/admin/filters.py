"""
Admin dashboard filters - bookings, rooms, customers.
"""
from django_filters import rest_framework as rf
from django.db.models import Q
from apps.bookings.models import Booking, BookingStatus, PaymentStatus
from apps.rooms.models import Room
from apps.accounts.models import User


class AdminBookingFilter(rf.FilterSet):
    booking_status = rf.ChoiceFilter(choices=BookingStatus.choices)
    payment_status = rf.ChoiceFilter(choices=PaymentStatus.choices)
    room_id = rf.UUIDFilter(field_name="room__uuid")
    check_in_from = rf.DateFilter(field_name="check_in_date", lookup_expr="gte")
    check_in_to = rf.DateFilter(field_name="check_in_date", lookup_expr="lte")
    search = rf.CharFilter(method="filter_search")

    class Meta:
        model = Booking
        fields = ["booking_status", "payment_status"]

    def filter_search(self, qs, name, value):
        if not value:
            return qs
        return qs.filter(
            Q(booking_reference__icontains=value)
            | Q(user__email__icontains=value)
            | Q(guest_name__icontains=value)
            | Q(guest_email__icontains=value)
        )


class AdminRoomFilter(rf.FilterSet):
    class Meta:
        model = Room
        fields = ["status", "room_type", "floor_number"]


class AdminCustomerFilter(rf.FilterSet):
    class Meta:
        model = User
        fields = ["role", "is_verified"]


class AdminEmployeeFilter(rf.FilterSet):
    role = rf.ChoiceFilter(choices=[
        ("super_admin", "Super Admin"),
        ("manager", "Manager"),
        ("receptionist", "Receptionist"),
        ("maintenance", "Maintenance"),
    ])
    search = rf.CharFilter(method="filter_search")

    class Meta:
        model = User
        fields = ["role"]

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
