"""
Per-night availability for the room booking calendar.

Shared by RoomViewSet `availability` and `RoomDetailSerializer` so the SPA can load
day colors from `GET /api/rooms/<id>/` when nested `/availability/` is not routed to Django.
"""
from __future__ import annotations

from datetime import date, timedelta

from django.utils import timezone

from apps.bookings.models import BookingHold, Reservation
from apps.rooms.models import Room

# Keep in sync with mobile `ROOM_CALENDAR_AVAILABILITY_HORIZON_DAYS`
CALENDAR_HORIZON_DAYS = 90
MAX_SPAN_DAYS = 400


def availability_calendar_days_for_range(room: Room, check_in: date, check_out: date) -> list[dict]:
    """
    One row per night in [check_in, check_out) (checkout date is exclusive, hotel-style).
    """
    if check_out <= check_in:
        return []
    span = (check_out - check_in).days
    if span > MAX_SPAN_DAYS:
        check_out = check_in + timedelta(days=MAX_SPAN_DAYS)

    now = timezone.now()
    has_active_hold = False
    try:
        has_active_hold = BookingHold.objects.filter(
            room=room,
            is_active=True,
            expires_at__gt=now,
        ).exists()
    except Exception:
        pass

    maintenance = (room.status or "").lower() == "maintenance"
    overlap = list(
        Reservation.objects.filter(
            room=room,
            canceled=False,
            hold=False,
        )
        .filter(check_in__lt=check_out, check_out__gt=check_in)
        .values_list("check_in", "check_out")
    )

    def night_blocked(night: date) -> bool:
        if maintenance or has_active_hold:
            return True
        n_end = night + timedelta(days=1)
        for ri, ro in overlap:
            if ri < n_end and ro > night:
                return True
        return False

    try:
        night_price = float(room.websites_price_per_night)
    except (TypeError, ValueError):
        night_price = None

    days_out: list[dict] = []
    cur = check_in
    while cur < check_out:
        ok = not night_blocked(cur)
        row: dict = {
            "date": str(cur),
            "available": ok,
            "status": "available" if ok else "booked",
        }
        if ok and night_price is not None:
            row["price"] = night_price
        days_out.append(row)
        cur += timedelta(days=1)
    return days_out


def default_detail_calendar_days(room: Room) -> list[dict]:
    """Next CALENDAR_HORIZON_DAYS nights from server “today”."""
    start = timezone.now().date()
    end = start + timedelta(days=CALENDAR_HORIZON_DAYS)
    return availability_calendar_days_for_range(room, start, end)
