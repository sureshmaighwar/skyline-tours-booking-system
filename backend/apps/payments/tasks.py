"""
Celery tasks for payments: timeout handling, refund processing, payment reminder emails.
"""
from celery import shared_task
from django.utils import timezone
from django.core.mail import send_mail
from django.conf import settings
from datetime import timedelta


PAYMENT_PENDING_TIMEOUT_MINUTES = getattr(settings, "PAYMENT_PENDING_TIMEOUT_MINUTES", 30)


@shared_task
def handle_payment_timeout():
    """
    Mark pending payments older than PAYMENT_PENDING_TIMEOUT_MINUTES as failed.
    Run periodically via Celery Beat (e.g. every 5–10 minutes).
    """
    from .models import Payment, PaymentStatus
    threshold = timezone.now() - timedelta(minutes=PAYMENT_PENDING_TIMEOUT_MINUTES)
    updated = Payment.objects.filter(
        status=PaymentStatus.PENDING,
        created_at__lt=threshold,
    ).update(status=PaymentStatus.FAILED, updated_at=timezone.now())
    return updated


@shared_task
def process_refund_task(payment_id, amount=None):
    """
    Async refund processing. payment_id can be UUID string or PK; amount optional.
    Returns dict with success and message.
    """
    from .payment_service import process_refund
    success, message = process_refund(payment_id, amount=amount)
    return {"success": success, "message": message}


@shared_task
def send_payment_reminder_emails():
    """
    Send payment reminder emails for bookings with payment_status pending
    and check_in in the future (e.g. next 3 days). Run daily via Celery Beat.
    """
    from apps.bookings.models import Booking, BookingStatus
    from apps.bookings.models import PaymentStatus as BookingPaymentStatus
    today = timezone.now().date()
    end = today + timedelta(days=3)
    bookings = Booking.objects.filter(
        payment_status=BookingPaymentStatus.PENDING,
        booking_status=BookingStatus.CONFIRMED,
        check_in_date__gte=today,
        check_in_date__lte=end,
    ).select_related("room", "user")
    sent = 0
    for booking in bookings:
        email = getattr(booking, "guest_email", None) or (booking.user.email if booking.user else None)
        if not email:
            continue
        subject = f"Payment reminder - {booking.booking_reference}"
        message = (
            f"Your booking is confirmed but payment is still pending.\n\n"
            f"Reference: {booking.booking_reference}\n"
            f"Room: {booking.room.room_number}\n"
            f"Check-in: {booking.check_in_date}\n"
            f"Check-out: {booking.check_out_date}\n"
            f"Amount due: {booking.total_price}\n\n"
            f"Please complete payment at your earliest convenience.\n"
            f"Thank you, Skyline Tours."
        )
        send_mail(
            subject,
            message,
            getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@skylinetours.com"),
            [email],
            fail_silently=True,
        )
        sent += 1
    return sent
