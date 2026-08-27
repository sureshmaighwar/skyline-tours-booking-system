"""
Contact app services: notify admin on new submission (optional, uses apps.emails).
"""
import logging
from django.conf import settings

logger = logging.getLogger(__name__)


def notify_admin_new_contact(submission):
    """
    Send a short email to admin(s) when a new contact form is submitted.
    Uses DEFAULT_FROM_EMAIL and ADMINS or a custom CONTACT_ADMIN_EMAIL.
    """
    to_list = getattr(settings, "CONTACT_ADMIN_EMAIL", None)
    if not to_list:
        to_list = [a[1] for a in getattr(settings, "ADMINS", ())]
    if not to_list:
        logger.debug("No CONTACT_ADMIN_EMAIL or ADMINS configured; skipping contact notification.")
        return
    if isinstance(to_list, str):
        to_list = [to_list]
    elif isinstance(to_list, (list, tuple)):
        to_list = [x for x in to_list if x]
    if not to_list:
        return
    try:
        from apps.emails.services import send_email
        subject = f"[Contact] {submission.get_subject_display()} from {submission.email}"
        context = {
            "name": submission.name,
            "email": submission.email,
            "phone": submission.phone or "—",
            "subject": submission.get_subject_display(),
            "message": submission.message,
        }
        send_email(
            to_list,
            subject,
            "contact_notification.html",
            context,
        )
    except Exception as e:
        logger.warning("Contact notification email failed: %s", e)


def notify_guest_contact_received(submission):
    """
    Send acknowledgement to the visitor after a successful contact form submit.
    Uses the same HTML branding as other transactional emails.
    """
    to = (submission.email or "").strip()
    if not to:
        return
    try:
        from apps.emails.services import send_email

        company = getattr(settings, "EMAIL_COMPANY_NAME", "Skyline Egypt Tours") or "Skyline Egypt Tours"
        subject = f"We received your message – {company}"
        context = {
            "name": submission.name,
            "subject": submission.get_subject_display(),
        }
        send_email([to], subject, "contact_acknowledgment.html", context)
    except Exception as e:
        logger.warning("Contact acknowledgement email failed: %s", e)
