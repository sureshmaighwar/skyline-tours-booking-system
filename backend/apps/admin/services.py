"""
Admin dashboard stats and report data (with caching).
"""
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from django.db.models import Sum, Count
from django.core.cache import cache

from apps.rooms.models import Room, RoomType
from apps.bookings.models import Booking, BookingStatus, PaymentStatus
from apps.payments.models import PaymentStatus as PayStatus  # noqa: F401
from apps.accounts.models import User  # noqa: F401

ADMIN_STATS_CACHE_TTL = 300  # 5 minutes
CACHE_KEY_STATS = "admin:dashboard:stats"
CACHE_KEY_BOOKINGS_TREND = "admin:dashboard:bookings_trend"
CACHE_KEY_REVENUE_TREND = "admin:dashboard:revenue_trend"
CACHE_KEY_OCCUPANCY_RATE = "admin:dashboard:occupancy_rate"
CACHE_KEY_TODAY = "admin:dashboard:today"


def get_dashboard_stats(use_cache=True):
    """Total rooms, today's bookings count, occupancy rate, revenue."""
    if use_cache:
        data = cache.get(CACHE_KEY_STATS)
        if data is not None:
            return data
    today = timezone.now().date()
    total_rooms = Room.objects.count()
    if total_rooms == 0:
        occupancy_rate = 0.0
    else:
        # Room-nights in last 30 days: non-cancelled bookings
        start = today - timedelta(days=30)
        # Room-nights in period: non-cancelled bookings
        booked = Booking.objects.exclude(booking_status=BookingStatus.CANCELLED).filter(
            check_in_date__lt=today + timedelta(days=1),
            check_out_date__gt=start,
        )
        room_nights_booked = 0
        for b in booked.only("check_in_date", "check_out_date"):
            in_start = max(b.check_in_date, start)
            out_end = min(b.check_out_date, today + timedelta(days=1))
            if out_end > in_start:
                room_nights_booked += (out_end - in_start).days
        room_nights_available = total_rooms * 30
        occupancy_rate = round((room_nights_booked / room_nights_available) * 100, 2) if room_nights_available else 0.0
    todays_bookings = Booking.objects.filter(created_at__date=today).exclude(
        booking_status=BookingStatus.CANCELLED,
    ).count()
    revenue_qs = Booking.objects.filter(payment_status=PaymentStatus.PAID)
    rev_agg = revenue_qs.aggregate(total=Sum("total_price"))
    revenue = rev_agg["total"] or Decimal("0.00")
    data = {
        "total_rooms": total_rooms,
        "todays_bookings": todays_bookings,
        "occupancy_rate": occupancy_rate,
        "revenue": revenue,
    }
    cache.set(CACHE_KEY_STATS, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_bookings_trend(use_cache=True):
    """Last 30 days: count per day."""
    if use_cache:
        data = cache.get(CACHE_KEY_BOOKINGS_TREND)
        if data is not None:
            return data
    today = timezone.now().date()
    start = today - timedelta(days=30)
    from django.db.models.functions import TruncDate
    qs = Booking.objects.filter(created_at__date__gte=start, created_at__date__lte=today).exclude(
        booking_status=BookingStatus.CANCELLED,
    ).annotate(day=TruncDate("created_at")).values("day").annotate(count=Count("id")).order_by("day")
    trend = [{"date": item["day"], "count": item["count"]} for item in qs]
    # Fill missing days with 0
    by_date = {d["date"]: d["count"] for d in trend}
    trend = [{"date": start + timedelta(days=i), "count": by_date.get(start + timedelta(days=i), 0)} for i in range(31)]
    data = {"trend": trend}
    cache.set(CACHE_KEY_BOOKINGS_TREND, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_revenue_trend(use_cache=True):
    """Last 12 months: revenue and count per month."""
    if use_cache:
        data = cache.get(CACHE_KEY_REVENUE_TREND)
        if data is not None:
            return data
    today = timezone.now().date()
    from django.db.models.functions import TruncMonth
    start = today.replace(day=1) - timedelta(days=365)
    qs = Booking.objects.filter(
        payment_status=PaymentStatus.PAID,
        created_at__date__gte=start,
        created_at__date__lte=today,
    ).annotate(
        month_date=TruncMonth("created_at"),
    ).values("month_date").annotate(
        revenue=Sum("total_price"),
        count=Count("id"),
    ).order_by("month_date")
    trend = []
    for item in qs:
        d = item["month_date"]
        if d:
            trend.append({
                "month": d.strftime("%Y-%m"),
                "year": d.year,
                "month_number": d.month,
                "revenue": item["revenue"] or Decimal("0.00"),
                "count": item["count"],
            })
    data = {"trend": trend}
    cache.set(CACHE_KEY_REVENUE_TREND, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_occupancy_by_room_type(use_cache=True):
    """Occupancy rate by room type (last 30 days)."""
    if use_cache:
        data = cache.get(CACHE_KEY_OCCUPANCY_RATE)
        if data is not None:
            return data
    today = timezone.now().date()
    start = today - timedelta(days=30)
    room_types = RoomType.objects.all()
    by_type = []
    total_available = 0
    total_booked = 0
    for rt in room_types:
        rooms = Room.objects.filter(room_type=rt)
        total_rooms = rooms.count()
        if total_rooms == 0:
            continue
        room_nights_avail = total_rooms * 30
        bookings = Booking.objects.exclude(booking_status=BookingStatus.CANCELLED).filter(
            room__room_type=rt,
            check_in_date__lt=today + timedelta(days=1),
            check_out_date__gt=start,
        )
        rn_booked = 0
        for b in bookings.only("check_in_date", "check_out_date"):
            in_start = max(b.check_in_date, start)
            out_end = min(b.check_out_date, today + timedelta(days=1))
            if out_end > in_start:
                rn_booked += (out_end - in_start).days
        rate = round((rn_booked / room_nights_avail) * 100, 2) if room_nights_avail else 0.0
        by_type.append({
            "room_type_id": rt.id,
            "room_type_code": rt.code,
            "room_type_name": rt.name,
            "total_rooms": total_rooms,
            "room_nights_available": room_nights_avail,
            "room_nights_booked": rn_booked,
            "occupancy_rate": rate,
        })
        total_available += room_nights_avail
        total_booked += rn_booked
    overall = round((total_booked / total_available) * 100, 2) if total_available else 0.0
    data = {"by_room_type": by_type, "overall_occupancy_rate": overall}
    cache.set(CACHE_KEY_OCCUPANCY_RATE, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_today_stats(use_cache=True):
    """Today's check-ins, check-outs, new bookings."""
    if use_cache:
        data = cache.get(CACHE_KEY_TODAY)
        if data is not None:
            return data
    today = timezone.now().date()
    check_ins = Booking.objects.filter(check_in_date=today).exclude(
        booking_status=BookingStatus.CANCELLED,
    ).count()
    check_outs = Booking.objects.filter(check_out_date=today).exclude(
        booking_status=BookingStatus.CANCELLED,
    ).count()
    new_bookings = Booking.objects.filter(created_at__date=today).exclude(
        booking_status=BookingStatus.CANCELLED,
    ).count()
    data = {"check_ins": check_ins, "check_outs": check_outs, "new_bookings": new_bookings}
    cache.set(CACHE_KEY_TODAY, data, ADMIN_STATS_CACHE_TTL)
    return data
