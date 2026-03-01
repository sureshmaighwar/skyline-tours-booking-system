"""
Send WebSocket events via channel layer. Use from views or Celery tasks.
Channel groups: rooms_{room_id}, admin, user_{user_id}, bookings_{booking_id}.
"""
from asgiref.sync import async_to_sync
from django.utils import timezone


def _group_send(group: str, event_type: str, payload: dict):
    try:
        from channels.layers import get_channel_layer
        layer = get_channel_layer()
        if not layer:
            return
        message = {"type": event_type, **payload}
        async_to_sync(layer.group_send)(group, message)
    except Exception:
        pass


def send_booking_status_update(booking, *, booking_status=None, payment_status=None):
    """Notify user and booking-specific channels."""
    payload = {
        "booking_id": str(booking.uuid),
        "booking_reference": booking.booking_reference,
        "booking_status": booking_status or booking.booking_status,
        "payment_status": payment_status or booking.payment_status,
    }
    if booking.user_id:
        _group_send(f"user_{booking.user_id}", "booking_status_update", payload)
    _group_send(f"bookings_{booking.uuid}", "booking_status_update", payload)


def send_payment_status_update(booking):
    """Notify user and booking channel after payment status change."""
    payload = {
        "booking_id": str(booking.uuid),
        "booking_reference": booking.booking_reference,
        "payment_status": booking.payment_status,
    }
    if booking.user_id:
        _group_send(f"user_{booking.user_id}", "payment_status_update", payload)
    _group_send(f"bookings_{booking.uuid}", "payment_status_update", payload)


def send_room_availability_changed(room_id, available: bool, reason: str = ""):
    """Notify room-specific channel (and optionally admin)."""
    payload = {
        "room_id": str(room_id),
        "available": available,
        "reason": reason,
    }
    _group_send(f"rooms_{room_id}", "room_availability_changed", payload)


def send_new_booking_notification(booking):
    """Notify admin channel for new booking (real-time dashboard)."""
    payload = {
        "booking_id": str(booking.uuid),
        "booking_reference": booking.booking_reference,
        "room_number": booking.room.room_number if booking.room_id else "",
        "check_in_date": str(booking.check_in_date),
        "check_out_date": str(booking.check_out_date),
        "total_price": str(booking.total_price),
        "created_at": booking.created_at.isoformat() if booking.created_at else "",
    }
    _group_send("admin", "new_booking_notification", payload)


def send_lock_status_changed(lock):
    """Notify lock/room channels (called from door_locks views)."""
    from asgiref.sync import async_to_sync
    try:
        from channels.layers import get_channel_layer
        layer = get_channel_layer()
        if not layer:
            return
        room_id = str(lock.room.uuid) if lock.room_id else str(lock.uuid)
        payload = {
            "type": "lock_status_changed",
            "room_id": room_id,
            "lock_id": str(lock.uuid),
            "is_locked": getattr(lock, "is_locked", True),
            "battery_level": getattr(lock, "battery_level", None),
        }
        async_to_sync(layer.group_send)(f"lock_{room_id}", payload)
        async_to_sync(layer.group_send)("admin", payload)
        async_to_sync(layer.group_send)(f"rooms_{room_id}", payload)
    except Exception:
        pass
