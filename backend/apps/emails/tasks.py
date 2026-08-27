"""
Celery tasks for email notifications. All sending is queued and uses apps.emails.services.
"""
from celery import shared_task
from django.utils import timezone
from datetime import timedelta


@shared_task(bind=True, max_retries=3)
def send_welcome_email(self, user_id):
    """Trigger: user registration."""
    from django.contrib.auth import get_user_model
    from apps.emails.services import send_welcome_email as do_send
    User = get_user_model()
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return
    if do_send(user):
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_booking_confirmation(self, booking_id):
    """Trigger: booking created."""
    from apps.bookings.models import Booking
    from apps.emails.services import send_booking_confirmation as do_send
    from apps.bookings.signals_ws import send_booking_status_update, send_new_booking_notification
    try:
        booking = Booking.objects.select_related("room", "room__room_type", "user").get(pk=booking_id)
    except Booking.DoesNotExist:
        return
    if do_send(booking):
        send_booking_status_update(booking)
        send_new_booking_notification(booking)
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_guest_booking_confirmation(self, booking_id):
    """Trigger: guest booking created (walk-in / no login)."""
    import logging

    from apps.bookings.models import Booking
    from apps.emails.services import send_guest_booking_confirmation_email as do_send

    log = logging.getLogger(__name__)
    try:
        booking = Booking.objects.select_related("room", "room__room_type", "user").get(pk=booking_id)
    except Booking.DoesNotExist:
        log.error("send_guest_booking_confirmation: booking %s not found", booking_id)
        return
    if do_send(booking):
        log.info("Sent guest booking confirmation for reservation %s", booking_id)
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_payment_receipt(self, booking_id, payment_id=None):
    """Trigger: payment successful."""
    from apps.bookings.models import Booking
    from apps.emails.services import send_payment_receipt as do_send
    from apps.bookings.signals_ws import send_payment_status_update
    try:
        booking = Booking.objects.select_related("room", "user").get(pk=booking_id)
    except Booking.DoesNotExist:
        return
    payment = None
    if payment_id:
        from apps.payments.models import Payment
        try:
            payment = Payment.objects.get(pk=payment_id)
        except Payment.DoesNotExist:
            pass
    if not payment and booking.payments.exists():
        payment = booking.payments.filter(status="success").order_by("-created_at").first()
    if do_send(booking, payment):
        send_payment_status_update(booking)
        return True
    raise self.retry(countdown=60)


@shared_task
def send_booking_reminder():
    """Celery Beat: daily at 9 AM. 24 hours before check-in."""
    from apps.bookings.models import Booking, BookingStatus, PaymentStatus as BookingPaymentStatus
    from apps.emails.services import send_booking_reminder as do_send
    tomorrow = timezone.now().date() + timedelta(days=1)
    bookings = Booking.objects.filter(
        check_in_date=tomorrow,
        booking_status=BookingStatus.CONFIRMED,
    ).exclude(
        payment_status=BookingPaymentStatus.PENDING,
    ).select_related("room", "user")
    sent = 0
    for booking in bookings:
        if do_send(booking):
            sent += 1
    return sent


@shared_task
def send_checkout_thankyou():
    """Celery Beat: daily at 10 AM. Check-out date = today."""
    from apps.bookings.models import Booking, BookingStatus
    from apps.emails.services import send_checkout_thankyou as do_send
    today = timezone.now().date()
    bookings = Booking.objects.filter(
        check_out_date=today,
        booking_status=BookingStatus.CONFIRMED,
    ).select_related("room", "user")
    sent = 0
    for booking in bookings:
        if do_send(booking):
            sent += 1
    return sent


@shared_task(bind=True, max_retries=3)
def send_password_reset(self, user_id, reset_link, is_booking_com_import=False):
    """Trigger: password reset request."""
    from django.contrib.auth import get_user_model
    from apps.emails.services import send_password_reset as do_send
    User = get_user_model()
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return
    if do_send(user, reset_link, is_booking_com_import=is_booking_com_import):
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_booking_cancellation(self, booking_id, refund_amount=None):
    """Trigger: booking cancelled."""
    from apps.bookings.models import Booking
    from apps.emails.services import send_booking_cancellation as do_send
    try:
        booking = Booking.objects.select_related("room", "user").get(pk=booking_id)
    except Booking.DoesNotExist:
        return
    if do_send(booking, refund_amount=refund_amount):
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_booking_updated(self, booking_id, change_summary=""):
    """Trigger: reservation changed (staff or API update)."""
    from apps.bookings.models import Booking
    from apps.emails.services import send_booking_updated_notification as do_send

    try:
        booking = Booking.objects.select_related("room", "room__room_type", "user").get(pk=booking_id)
    except Booking.DoesNotExist:
        return
    if do_send(booking, change_summary=change_summary or ""):
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_booking_confirmed(self, booking_id):
    """Trigger: reservation marked confirmed (e.g. admin) without payment receipt in same step."""
    from apps.bookings.models import Booking
    from apps.emails.services import send_booking_confirmed_notification as do_send

    try:
        booking = Booking.objects.select_related("room", "room__room_type", "user").get(pk=booking_id)
    except Booking.DoesNotExist:
        return
    if do_send(booking):
        return True
    raise self.retry(countdown=60)


@shared_task(bind=True, max_retries=3)
def send_internal_room_catalog(self, room_id, event="created", change_summary=""):
    """Internal ops: new/updated room catalog entry."""
    from django.conf import settings
    from apps.rooms.models import Room
    from apps.emails.services import send_internal_room_catalog_email as do_send

    if not getattr(settings, "EMAIL_INTERNAL_ALERTS", None):
        return
    try:
        room = Room.objects.select_related("room_type", "room_status", "building").get(pk=room_id)
    except Room.DoesNotExist:
        return
    if do_send(room, event=event or "created", change_summary=change_summary or ""):
        return True
    return


@shared_task
def broadcast_product_announcement(subject: str, message: str, headline: str = ""):
    """Super-admin: email all customers who opted in to product / maintenance announcements."""
    from apps.emails.services import broadcast_product_announcement_emails as do_broadcast

    return do_broadcast(subject, message, headline or "")
