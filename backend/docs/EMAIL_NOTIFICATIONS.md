# Email notification system

## Overview

- **Development**: Emails are sent via `django.core.mail.backends.console.EmailBackend` (printed to console).
- **Production**: Set `SENDGRID_API_KEY` in `.env`; the app uses `apps.emails.backends.SendGridBackend` to send via SendGrid API.

## Settings (.env)

| Variable | Description |
|----------|-------------|
| `DEFAULT_FROM_EMAIL` | From address (default: `bookings@skylinetours.com`) |
| `SERVER_EMAIL` | Reply-to / support (default: `support@skylinetours.com`) |
| `EMAIL_BACKEND` | Override backend (e.g. `django.core.mail.backends.console.EmailBackend`) |
| `SENDGRID_API_KEY` | SendGrid API key; when set, SendGrid backend is used |
| `EMAIL_ADMIN_BCC` | Comma-separated emails to BCC on all outgoing (optional) |
| `CANCELLATION_POLICY_URL` | Link for cancellation policy in templates |
| `FRONTEND_URL` | Base URL for review link, reset password, etc. |

## Email templates

Location: `apps/emails/templates/emails/`

| Template | Trigger | Main context variables |
|----------|---------|------------------------|
| `welcome_email.html` | User registration | `user_name`, `user_email` |
| `booking_confirmation.html` | Booking created | `user_name`, `booking_reference`, `room_number`, `room_type`, `check_in_date`, `check_out_date`, `total_price`, `guest_count`, `nights` |
| `payment_receipt.html` | Payment successful | `user_name`, `booking_reference`, `room_number`, `check_in_date`, `check_out_date`, `total_price`, `transaction_id`, `payment_method` |
| `booking_reminder.html` | 24h before check-in (Beat) | `user_name`, `booking_reference`, `room_number`, `check_in_date`, `check_out_date` |
| `checkout_thankyou.html` | Check-out date (Beat) | `user_name`, `booking_reference`, `room_number`, `check_out_date`, `review_url` |
| `password_reset.html` | Password reset request | `user_name`, `reset_link` |
| `booking_cancellation.html` | Booking cancelled | `user_name`, `booking_reference`, `room_number`, `check_in_date`, `check_out_date`, `refund_amount` |

All templates receive base context: `hotel_name`, `hotel_contact`, `hotel_address`, `reply_to`, `cancellation_policy_url`, `review_url`, `frontend_url`.

## Celery tasks (`apps.emails.tasks`)

| Task | Trigger | Celery Beat |
|------|---------|-------------|
| `send_welcome_email(user_id)` | After registration | — |
| `send_booking_confirmation(booking_id)` | Booking created | — |
| `send_payment_receipt(booking_id, payment_id=None)` | Payment successful | — |
| `send_booking_reminder()` | — | Daily (e.g. 9 AM) |
| `send_checkout_thankyou()` | — | Daily (e.g. 10 AM) |
| `send_password_reset(user_id, reset_link)` | Password reset request | — |
| `send_booking_cancellation(booking_id, refund_amount=None)` | Booking cancelled | — |

## Celery Beat schedule

In `config/settings.py`:

- `send-booking-reminders`: `apps.emails.tasks.send_booking_reminder` — daily (24h before check-in).
- `send-checkout-thankyou`: `apps.emails.tasks.send_checkout_thankyou` — daily (check-out date).

To run at fixed times (e.g. 9 AM and 10 AM), use crontab in production:

```python
from celery.schedules import crontab

"send-booking-reminders": {
    "task": "apps.emails.tasks.send_booking_reminder",
    "schedule": crontab(hour=9, minute=0),
},
"send-checkout-thankyou": {
    "task": "apps.emails.tasks.send_checkout_thankyou",
    "schedule": crontab(hour=10, minute=0),
},
```

## SendGrid setup

1. Create a SendGrid account and obtain an API key (Mail Send > API Keys).
2. Add to `.env`: `SENDGRID_API_KEY=SG.xxx`
3. Verify sender (e.g. `bookings@skylinetours.com`) in SendGrid Sender Authentication.
4. (Optional) Set `EMAIL_ADMIN_BCC` for admin copies.

## Attachment support

`apps.emails.services.send_email()` accepts `attachments`: list of `(filename, content, mimetype)`. Example for PDF invoice:

```python
# In a view or task after generating PDF
send_email(..., attachments=[("invoice.pdf", pdf_bytes, "application/pdf")])
```

## Testing

- **Development**: Run the app and trigger actions (register, book, pay, cancel); emails appear in the console.
- **Unit tests**: Mock `send_mail` or the email backend; assert task calls and template rendering.
- **SendGrid**: Use a test API key or SendGrid sandbox to avoid sending real mail.
