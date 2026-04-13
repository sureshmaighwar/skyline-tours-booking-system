"""
Email service: template rendering, SendGrid/console sending, BCC, attachments.
"""
import logging
from datetime import date
from urllib.parse import quote
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils.html import strip_tags

logger = logging.getLogger(__name__)

DEFAULT_FROM = getattr(settings, "DEFAULT_FROM_EMAIL", "bookings@skylinetours.com")
REPLY_TO = getattr(settings, "SERVER_EMAIL", "support@skylinetours.com")
ADMIN_BCC = getattr(settings, "EMAIL_ADMIN_BCC", [])
CANCELLATION_POLICY_URL = getattr(settings, "CANCELLATION_POLICY_URL", "")
REVIEW_URL = getattr(settings, "FRONTEND_URL", "http://localhost:8081") + "/review"
HOTEL_NAME = "Skyline Tours"
HOTEL_CONTACT = "support@skylinetours.com"
HOTEL_ADDRESS = "123 Skyline Boulevard, City, State 12345"


def _base_context():
    return {
        "hotel_name": HOTEL_NAME,
        "hotel_contact": HOTEL_CONTACT,
        "hotel_address": HOTEL_ADDRESS,
        "reply_to": REPLY_TO,
        "cancellation_policy_url": CANCELLATION_POLICY_URL or (getattr(settings, "FRONTEND_URL", "") + "/policies/cancellation"),
        "review_url": REVIEW_URL,
        "frontend_url": getattr(settings, "FRONTEND_URL", "http://localhost:8081"),
    }


def _render_template(template_name, context):
    full_context = {**_base_context(), **context}
    html = render_to_string(f"emails/{template_name}", full_context)
    return html, strip_tags(html)


def send_email(to_list, subject, template_name, context, bcc=None, attachments=None, reply_to=None):
    """
    Render template and send via Django email backend.
    to_list: list of recipient emails
    attachments: list of (filename, content, mimetype)
    """
    if not to_list:
        return False
    try:
        html_content, text_content = _render_template(template_name, context)
        bcc_list = list(bcc or []) + list(ADMIN_BCC)
        reply_to_list = [reply_to or REPLY_TO]
        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_content,
            from_email=DEFAULT_FROM,
            to=to_list,
            bcc=bcc_list if bcc_list else None,
            reply_to=reply_to_list,
        )
        msg.attach_alternative(html_content, "text/html")
        if attachments:
            for filename, content, mimetype in attachments:
                msg.attach(filename, content, mimetype)
        msg.send(fail_silently=True)
        return True
    except Exception as e:
        logger.exception("Email send failed: %s", e)
        return False


def send_welcome_email(user):
    """Send welcome email after registration."""
    to = [user.email] if user.email else []
    if not to:
        return False
    context = {
        "user_name": user.get_full_name() or user.username or "Guest",
        "user_email": user.email,
    }
    return send_email(
        to,
        f"Welcome to {HOTEL_NAME}",
        "welcome_email.html",
        context,
    )


def _to_date(value):
    """Convert value to date if it's a string (e.g. from serializer)."""
    if value is None:
        return None
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        return date.fromisoformat(value) if value else None
    return None


def send_guest_booking_confirmation_email(booking):
    """
    Guest checkout: same facts as booking confirmation plus register link and newsletter flag.
    """
    email = (booking.guest_email or "").strip() or (booking.user.email if booking.user else None)
    if not email:
        return False
    room = booking.room
    check_in = _to_date(booking.check_in_date)
    check_out = _to_date(booking.check_out_date)
    nights = (check_out - check_in).days if check_in and check_out else 0
    fe = getattr(settings, "FRONTEND_URL", "http://localhost:8081").rstrip("/")
    register_link = f"{fe}/register?email={quote(email)}"
    context = {
        "user_name": booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": room.room_number if room else "",
        "room_name": getattr(room, "room_name", "") or "",
        "room_type": room.room_type.type if room and room.room_type else "",
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
        "total_price": booking.total_price,
        "guest_count": booking.guest_count,
        "nights": nights,
        "newsletter_subscribed": getattr(booking, "newsletter_subscribed", True),
        "register_link": register_link,
    }
    return send_email(
        [email],
        f"Booking Confirmation - {booking.booking_reference}",
        "guest_booking_confirmation.html",
        context,
    )


def send_booking_confirmation(booking):
    """Booking created: reference, room, dates, total, policies."""
    email = booking.guest_email or (booking.user.email if booking.user else None)
    if not email:
        return False
    room = booking.room
    check_in = _to_date(booking.check_in_date)
    check_out = _to_date(booking.check_out_date)
    nights = (check_out - check_in).days if check_in and check_out else 0
    context = {
        "user_name": (booking.user.get_full_name() if booking.user else None) or booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": room.room_number if room else "",
        "room_type": room.room_type.type if room and room.room_type else "",
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
        "total_price": booking.total_price,
        "guest_count": booking.guest_count,
        "nights": nights,
    }
    return send_email(
        [email],
        f"Booking Confirmation - {booking.booking_reference}",
        "booking_confirmation.html",
        context,
    )


def send_payment_receipt(booking, payment=None):
    """Payment successful: transaction details."""
    email = booking.guest_email or (booking.user.email if booking.user else None)
    if not email:
        return False
    context = {
        "user_name": (booking.user.get_full_name() if booking.user else None) or booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": booking.room.room_number if booking.room_id else "",
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
        "total_price": booking.total_price,
        "transaction_id": payment.transaction_id if payment else "",
        "payment_method": (payment.get_payment_method_display() if payment and hasattr(payment, "get_payment_method_display") else "Payment"),
    }
    return send_email(
        [email],
        f"Payment Receipt - {booking.booking_reference}",
        "payment_receipt.html",
        context,
    )


def send_booking_reminder(booking):
    """24 hours before check-in."""
    email = booking.guest_email or (booking.user.email if booking.user else None)
    if not email:
        return False
    context = {
        "user_name": (booking.user.get_full_name() if booking.user else None) or booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": booking.room.room_number if booking.room_id else "",
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
    }
    return send_email(
        [email],
        f"Reminder: Check-in tomorrow - {booking.booking_reference}",
        "booking_reminder.html",
        context,
    )


def send_checkout_thankyou(booking):
    """After check-out with review request."""
    email = booking.guest_email or (booking.user.email if booking.user else None)
    if not email:
        return False
    context = {
        "user_name": (booking.user.get_full_name() if booking.user else None) or booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": booking.room.room_number if booking.room_id else "",
        "check_out_date": booking.check_out_date,
    }
    return send_email(
        [email],
        f"Thank you for staying with us - {booking.booking_reference}",
        "checkout_thankyou.html",
        context,
    )


def send_password_reset(user, reset_link):
    """Password reset with secure token link."""
    to = [user.email] if user.email else []
    if not to:
        return False
    context = {
        "user_name": user.get_full_name() or user.username or "User",
        "reset_link": reset_link,
    }
    return send_email(
        to,
        "Reset your password - Skyline Tours",
        "password_reset.html",
        context,
    )


def send_booking_cancellation(booking, refund_amount=None):
    """Booking cancelled with refund details."""
    email = booking.guest_email or (booking.user.email if booking.user else None)
    if not email:
        return False
    context = {
        "user_name": (booking.user.get_full_name() if booking.user else None) or booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": booking.room.room_number if booking.room_id else "",
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
        "refund_amount": refund_amount or 0,
    }
    return send_email(
        [email],
        f"Booking Cancelled - {booking.booking_reference}",
        "booking_cancellation.html",
        context,
    )
