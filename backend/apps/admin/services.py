"""
Admin dashboard stats and report data (with caching).
"""
import hashlib
import logging
from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import FieldError
from django.db import connection
from django.db.models import Sum, Count, Q, F
from django.utils import timezone

from apps.core.cache import safe_cache_get, safe_cache_get_with_ok, safe_cache_set
from apps.rooms.models import Room, RoomType
from apps.bookings.models import Booking

logger = logging.getLogger(__name__)

ADMIN_STATS_CACHE_TTL = 300  # 5 minutes
CACHE_KEY_STATS = "admin:dashboard:stats"
CACHE_KEY_BOOKINGS_TREND = "admin:dashboard:bookings_trend"
CACHE_KEY_REVENUE_TREND = "admin:dashboard:revenue_trend"
CACHE_KEY_OCCUPANCY_RATE = "admin:dashboard:occupancy_rate"
CACHE_KEY_TODAY = "admin:dashboard:today"


def _room_nights_sum_30d_python(today, start):
    """Fallback when not using PostgreSQL (e.g. SQLite tests): same semantics as SQL path."""
    period_end = today + timedelta(days=1)
    booked = Booking.objects.filter(canceled=False).filter(
        check_in__lt=period_end,
        check_out__gt=start,
    ).only("check_in", "check_out")
    room_nights_booked = 0
    for b in booked:
        in_start = max(b.check_in, start)
        out_end = min(b.check_out, period_end)
        if out_end > in_start:
            room_nights_booked += (out_end - in_start).days
    return room_nights_booked


def _room_nights_sum_30d(today, start):
    """Sum intersecting room-nights in [start, period_end) for non-cancelled reservations."""
    period_end = today + timedelta(days=1)
    if connection.vendor != "postgresql":
        return _room_nights_sum_30d_python(today, start)
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT COALESCE(SUM(
                    CASE WHEN LEAST(check_out, %s::date) > GREATEST(check_in, %s::date) THEN
                        (LEAST(check_out, %s::date) - GREATEST(check_in, %s::date))
                    ELSE 0 END
                ), 0)
                FROM reservations
                WHERE canceled = FALSE
                  AND check_in < %s::date
                  AND check_out > %s::date
                """,
                [
                    period_end,
                    start,
                    period_end,
                    start,
                    period_end,
                    start,
                ],
            )
            row = cursor.fetchone()
            return int(row[0]) if row else 0
    except Exception:
        return _room_nights_sum_30d_python(today, start)


def _room_nights_by_room_type_python(today, start):
    """Per-room-type room nights (fallback)."""
    period_end = today + timedelta(days=1)
    room_types = RoomType.objects.all()
    out = {}
    for rt in room_types:
        rooms = Room.objects.filter(room_type=rt)
        total_rooms = rooms.count()
        if total_rooms == 0:
            continue
        bookings = Booking.objects.filter(canceled=False, room__room_type=rt).filter(
            check_in__lt=period_end,
            check_out__gt=start,
        ).only("check_in", "check_out")
        rn_booked = 0
        for b in bookings:
            in_start = max(b.check_in, start)
            out_end = min(b.check_out, period_end)
            if out_end > in_start:
                rn_booked += (out_end - in_start).days
        out[rt.id] = rn_booked
    return out


def _room_nights_by_room_type_sql(today, start):
    period_end = today + timedelta(days=1)
    if connection.vendor != "postgresql":
        return _room_nights_by_room_type_python(today, start)
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT r.room_type_id,
                  COALESCE(SUM(
                    CASE WHEN LEAST(b.check_out, %s::date) > GREATEST(b.check_in, %s::date) THEN
                      (LEAST(b.check_out, %s::date) - GREATEST(b.check_in, %s::date))
                    ELSE 0 END
                  ), 0)
                FROM reservations b
                INNER JOIN rooms r ON r.id = b.room_id
                WHERE b.canceled = FALSE
                  AND b.check_in < %s::date
                  AND b.check_out > %s::date
                GROUP BY r.room_type_id
                """,
                [
                    period_end,
                    start,
                    period_end,
                    start,
                    period_end,
                    start,
                ],
            )
            return {int(r[0]): int(r[1]) for r in cursor.fetchall()}
    except Exception:
        return _room_nights_by_room_type_python(today, start)


def get_dashboard_stats(use_cache=True):
    """Total rooms, today's bookings count, occupancy rate, revenue."""
    cache_degraded = False  # True if cache backend failed read or write
    if use_cache:
        data, ok = safe_cache_get_with_ok(CACHE_KEY_STATS)
        if not ok:
            cache_degraded = True
        if ok and data is not None:
            if isinstance(data, dict):
                out = {**data, "cache_status": "ok"}
                return out
            return data
    today = timezone.now().date()
    total_rooms = Room.objects.count()
    if total_rooms == 0:
        occupancy_rate = 0.0
    else:
        start = today - timedelta(days=30)
        room_nights_booked = _room_nights_sum_30d(today, start)
        room_nights_available = total_rooms * 30
        occupancy_rate = round((room_nights_booked / room_nights_available) * 100, 2) if room_nights_available else 0.0
    todays_bookings = (
        Booking.objects.filter(canceled=False)
        .filter(Q(confirmation_date__date=today) | Q(holding_date__date=today) | Q(check_in=today))
        .count()
    )
    revenue_qs = Booking.objects.filter(canceled=False).filter(actually_paid__gte=F("total_payment"))
    rev_agg = revenue_qs.aggregate(total=Sum("total_payment"))
    revenue = rev_agg["total"] or Decimal("0.00")
    data = {
        "total_rooms": total_rooms,
        "todays_bookings": todays_bookings,
        "todays_reservations": todays_bookings,
        "occupancy_rate": occupancy_rate,
        "revenue": revenue,
    }
    if use_cache:
        wrote = safe_cache_set(CACHE_KEY_STATS, data, ADMIN_STATS_CACHE_TTL)
        if not wrote:
            cache_degraded = True
    data["cache_status"] = "degraded" if cache_degraded else "ok"
    return data


def get_bookings_trend(use_cache=True):
    """Last 30 days: count per day (by check_in)."""
    if use_cache:
        data = safe_cache_get(CACHE_KEY_BOOKINGS_TREND)
        if data is not None:
            return data
    today = timezone.now().date()
    start = today - timedelta(days=30)
    try:
        # check_in is a DateField — do not use check_in__date (that lookup is for DateTimeField only).
        qs = (
            Booking.objects.filter(check_in__gte=start, check_in__lte=today, canceled=False)
            .values("check_in")
            .annotate(count=Count("id"))
            .order_by("check_in")
        )
        trend = [{"date": item["check_in"], "count": item["count"]} for item in qs]
        by_date = {d["date"]: d["count"] for d in trend}
        trend = [{"date": start + timedelta(days=i), "count": by_date.get(start + timedelta(days=i), 0)} for i in range(31)]
        data = {"trend": trend}
    except FieldError as e:
        logger.warning("get_bookings_trend FieldError (returning empty trend): %s", e)
        data = {"trend": [{"date": start + timedelta(days=i), "count": 0} for i in range(31)]}
    safe_cache_set(CACHE_KEY_BOOKINGS_TREND, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_revenue_trend(use_cache=True):
    """Last 12 months: revenue and count per month."""
    if use_cache:
        data = safe_cache_get(CACHE_KEY_REVENUE_TREND)
        if data is not None:
            return data
    today = timezone.now().date()
    from django.db.models.functions import ExtractMonth, ExtractYear

    start = today.replace(day=1) - timedelta(days=365)
    # Use ExtractYear/ExtractMonth on DateField — TruncMonth can raise FieldError on DateField (PostgreSQL).
    qs = (
        Booking.objects.filter(
            canceled=False,
            actually_paid__gte=F("total_payment"),
            check_in__gte=start,
            check_in__lte=today,
        )
        .annotate(y=ExtractYear("check_in"), m=ExtractMonth("check_in"))
        .values("y", "m")
        .annotate(revenue=Sum("total_payment"), count=Count("id"))
        .order_by("y", "m")
    )
    trend = []
    for item in qs:
        y, m = item.get("y"), item.get("m")
        if y is None or m is None:
            continue
        trend.append(
            {
                "month": f"{int(y):04d}-{int(m):02d}",
                "year": int(y),
                "month_number": int(m),
                "revenue": item["revenue"] or Decimal("0.00"),
                "count": item["count"],
            }
        )
    data = {"trend": trend}
    safe_cache_set(CACHE_KEY_REVENUE_TREND, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_occupancy_by_room_type(use_cache=True):
    """Occupancy rate by room type (last 30 days)."""
    if use_cache:
        data = safe_cache_get(CACHE_KEY_OCCUPANCY_RATE)
        if data is not None:
            return data
    today = timezone.now().date()
    start = today - timedelta(days=30)
    rn_by_type = _room_nights_by_room_type_sql(today, start)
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
        rn_booked = rn_by_type.get(rt.id, 0)
        rate = round((rn_booked / room_nights_avail) * 100, 2) if room_nights_avail else 0.0
        by_type.append(
            {
                "room_type_id": rt.id,
                "room_type_code": rt.type,
                "room_type_name": rt.type,
                "total_rooms": total_rooms,
                "room_nights_available": room_nights_avail,
                "room_nights_booked": rn_booked,
                "occupancy_rate": rate,
            }
        )
        total_available += room_nights_avail
        total_booked += rn_booked
    overall = round((total_booked / total_available) * 100, 2) if total_available else 0.0
    data = {"by_room_type": by_type, "overall_occupancy_rate": overall}
    safe_cache_set(CACHE_KEY_OCCUPANCY_RATE, data, ADMIN_STATS_CACHE_TTL)
    return data


def get_today_stats(use_cache=True):
    """Today's check-ins, check-outs, new bookings."""
    if use_cache:
        data = safe_cache_get(CACHE_KEY_TODAY)
        if data is not None:
            return data
    today = timezone.now().date()
    check_ins = Booking.objects.filter(check_in=today, canceled=False).count()
    check_outs = Booking.objects.filter(check_out=today, canceled=False).count()
    new_bookings = Booking.objects.filter(confirmation_date__date=today, canceled=False).count()
    data = {
        "check_ins": check_ins,
        "check_outs": check_outs,
        "new_bookings": new_bookings,
        "new_reservations": new_bookings,
    }
    safe_cache_set(CACHE_KEY_TODAY, data, ADMIN_STATS_CACHE_TTL)
    return data


def create_alert_for_recurring_errors():
    """
    Create or update SystemAlert rows when the same error text appears 5+ times in the last hour.
    Safe to call from Celery Beat.
    """
    try:
        from django.db.models import Count

        from apps.admin.models import SystemAlert, SystemHealthLog

        one_hour_ago = timezone.now() - timedelta(hours=1)
        qs = (
            SystemHealthLog.objects.filter(
                created_at__gte=one_hour_ago,
                severity__in=[SystemHealthLog.Severity.ERROR, SystemHealthLog.Severity.CRITICAL],
            )
            .exclude(error_message="")
            .values("error_message")
            .annotate(c=Count("id"))
            .filter(c__gte=5)
        )
        for row in qs:
            msg = (row.get("error_message") or "").strip()
            if not msg:
                continue
            dedupe_key = "err:" + hashlib.sha256(msg.encode("utf-8")).hexdigest()[:40]
            title = f"Recurring error ({row['c']}×/h): {msg[:100]}"
            detail = f"This error was logged {row['c']} times in the last hour."
            SystemAlert.objects.update_or_create(
                dedupe_key=dedupe_key,
                defaults={
                    "title": title[:255],
                    "detail": detail,
                    "severity": SystemAlert.Severity.ERROR,
                    "subsystem": SystemAlert.Subsystem.API,
                    "resolved": False,
                },
            )
    except Exception:
        pass
