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
REPLY_TO = getattr(settings, "EMAIL_PUBLIC_CONTACT", None) or getattr(settings, "SERVER_EMAIL", "support@skylinetours.com")
ADMIN_BCC = getattr(settings, "EMAIL_ADMIN_BCC", [])
CANCELLATION_POLICY_URL = getattr(settings, "CANCELLATION_POLICY_URL", "")
REVIEW_URL = getattr(settings, "FRONTEND_URL", "http://localhost:8081") + "/review"
# Fallback when branding env is unset (tests / local)
_FALLBACK_HOTEL = "Skyline Egypt Tours"


def _company_name() -> str:
    return getattr(settings, "EMAIL_COMPANY_NAME", _FALLBACK_HOTEL) or _FALLBACK_HOTEL


def _base_context():
    addr = getattr(settings, "EMAIL_COMPANY_ADDRESS", "").strip()
    logo = getattr(settings, "EMAIL_BRAND_LOGO_URL", "").strip()
    desc = getattr(settings, "EMAIL_COMPANY_DESCRIPTION", "").strip()
    return {
        "hotel_name": _company_name(),
        "hotel_contact": getattr(settings, "EMAIL_PUBLIC_CONTACT", None) or getattr(settings, "SERVER_EMAIL", ""),
        "hotel_address": addr,
        "company_tagline": getattr(settings, "EMAIL_COMPANY_TAGLINE", "").strip(),
        "company_description": desc,
        "brand_logo_url": logo or None,
        "reply_to": REPLY_TO,
        "cancellation_policy_url": CANCELLATION_POLICY_URL or (getattr(settings, "FRONTEND_URL", "") + "/policies/cancellation"),
        "review_url": REVIEW_URL,
        "frontend_url": getattr(settings, "FRONTEND_URL", "http://localhost:8081"),
    }


def _render_template(template_name, context):
    full_context = {**_base_context(), **context}
    html = render_to_string(f"emails/{template_name}", full_context)
    return html, strip_tags(html)


def send_email(
    to_list,
    subject,
    template_name,
    context,
    bcc=None,
    attachments=None,
    reply_to=None,
    *,
    skip_admin_bcc: bool = False,
):
    """
    Render template and send via Django email backend.
    to_list: list of recipient emails
    attachments: list of (filename, content, mimetype)
    skip_admin_bcc: set True for purely internal notices where EMAIL_ADMIN_BCC should not apply.
    """
    if not to_list:
        return False
    try:
        html_content, text_content = _render_template(template_name, context)
        bcc_list = list(bcc or [])
        if not skip_admin_bcc:
            bcc_list = bcc_list + list(ADMIN_BCC)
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
        f"Welcome to {_company_name()}",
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


def booking_recipient_email(booking):
    """Guest checkout email, else linked account email."""
    raw = (getattr(booking, "guest_email", None) or "").strip()
    if raw:
        return raw
    if booking.user_id and booking.user and (booking.user.email or "").strip():
        return booking.user.email.strip()
    return None


def _booking_snapshot_context(booking):
    room = booking.room
    check_in = _to_date(booking.check_in_date)
    check_out = _to_date(booking.check_out_date)
    nights = (check_out - check_in).days if check_in and check_out else 0
    return {
        "user_name": (booking.user.get_full_name() if booking.user else None) or booking.guest_name or "Guest",
        "booking_reference": booking.booking_reference,
        "room_number": room.room_number if room else "",
        "room_name": getattr(room, "room_name", "") or "",
        "room_type": room.room_type.type if room and room.room_type else "",
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
        "total_price": booking.total_price,
        "guest_count": booking.guest_count,
        "nights": nights,
        "payment_status": booking.get_payment_status_display(),
        "confirmed": bool(getattr(booking, "confirmed", False)),
        "canceled": bool(getattr(booking, "canceled", False)),
    }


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


def send_password_reset(user, reset_link, *, is_booking_com_import: bool = False):
    """Password reset with secure token link.

    ``is_booking_com_import``: guest account created from Booking.com Excel/import; copy explains OTA origin.
    """
    to = [user.email] if user.email else []
    if not to:
        return False
    context = {
        "user_name": user.get_full_name() or user.username or "User",
        "reset_link": reset_link,
        "is_booking_com_import": bool(is_booking_com_import),
    }
    subject = (
        f"Set your password – {_company_name()}"
        if is_booking_com_import
        else f"Reset your password – {_company_name()}"
    )
    return send_email(
        to,
        subject,
        "password_reset.html",
        context,
    )


def send_verification_link_email(user, verify_url: str) -> bool:
    """Account registration: verify email address (HTML, same branding as other mail)."""
    to = [user.email] if getattr(user, "email", None) else []
    if not to:
        return False
    context = {
        "user_name": user.get_full_name() or user.get_username() or "Guest",
        "verify_url": verify_url,
    }
    return send_email(
        to,
        f"Confirm your email – {_company_name()}",
        "email_verification.html",
        context,
    )


def send_booking_updated_notification(booking, change_summary: str = "") -> bool:
    """Guest-facing: reservation was modified (dates, room, totals, etc.)."""
    if not getattr(settings, "EMAIL_NOTIFY_BOOKING_UPDATES", True):
        return False
    email = booking_recipient_email(booking)
    if not email or booking.canceled:
        return False
    ctx = {**_booking_snapshot_context(booking), "change_summary": (change_summary or "").strip()}
    return send_email(
        [email],
        f"Your reservation was updated – {booking.booking_reference}",
        "booking_updated.html",
        ctx,
    )


def send_booking_confirmed_notification(booking) -> bool:
    """Guest-facing: reservation marked confirmed (e.g. admin or policy) without duplicating payment receipt."""
    email = booking_recipient_email(booking)
    if not email or booking.canceled:
        return False
    ctx = _booking_snapshot_context(booking)
    return send_email(
        [email],
        f"Your stay is confirmed – {booking.booking_reference}",
        "booking_confirmed.html",
        ctx,
    )


def send_internal_room_catalog_email(room, *, event: str, change_summary: str = "") -> bool:
    """
    Internal ops: new or updated room in catalog. Recipients: EMAIL_INTERNAL_ALERTS only.
    event: 'created' | 'updated'
    """
    to_list = list(getattr(settings, "EMAIL_INTERNAL_ALERTS", []) or [])
    if not to_list:
        return False
    rt = room.room_type.type if getattr(room, "room_type_id", None) and room.room_type else ""
    context = {
        "event": event,
        "room_number": room.room_number,
        "room_name": getattr(room, "room_name", "") or "",
        "room_type": rt,
        "floor_number": getattr(room, "floor_number", ""),
        "rate": str(getattr(room, "websites_price_per_night", "") or ""),
        "frontend_url": getattr(settings, "FRONTEND_URL", "").rstrip("/"),
        "change_summary": (change_summary or "").strip(),
    }
    subj = f"[{_company_name()}] Room {event}: {room.room_number}"
    return send_email(
        to_list,
        subj,
        "internal_room_catalog.html",
        context,
        skip_admin_bcc=True,
    )


def broadcast_product_announcement_emails(subject: str, body_text: str, headline: str = "") -> dict:
    """
    Send a product / maintenance message to customers who opted in (`User.product_announcement_opt_in`).
    Staff accounts are excluded (customer user_type only).
    """
    from apps.accounts.models import ROLE_SLUG_TO_DISPLAY, User, UserRole

    display = ROLE_SLUG_TO_DISPLAY.get(UserRole.CUSTOMER.value, "Customer")
    raw = (
        User.objects.filter(
            is_active=True,
            product_announcement_opt_in=True,
            user_type__type=display,
        )
        .exclude(email="")
        .values_list("email", flat=True)
    )
    emails = sorted({(e or "").strip().lower() for e in raw if e})
    headline = (headline or "").strip() or subject
    sent = 0
    for email in emails:
        ctx = {
            "email_headline": headline,
            "body_text": (body_text or "").strip(),
        }
        if send_email(
            [email],
            subject,
            "product_announcement.html",
            ctx,
            skip_admin_bcc=True,
        ):
            sent += 1
    return {"recipient_count": len(emails), "send_success_count": sent}


def send_booking_cancellation(booking, refund_amount=None):
    """Booking cancelled with refund details."""
    email = booking_recipient_email(booking)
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
