"""django-filter FilterSet for reservations API (prompt_07)."""
from django_filters import rest_framework as filters

from .models import Reservation


class ReservationFilter(filters.FilterSet):
    class Meta:
        model = Reservation
        fields = ["user", "room", "platform", "confirmed", "canceled", "hold"]
