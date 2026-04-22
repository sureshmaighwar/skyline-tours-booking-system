# Email notification system

## Overview

- **Development**: Use `EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend` (emails print to the Django console).
- **Production (SendGrid)**: Set `SENDGRID_API_KEY`; settings switch to `apps.emails.backends.SendGridBackend` (takes priority over SMTP).
- **Production (Gmail / Workspace SMTP + XOAUTH2)**: Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `EMAIL_HOST_USER` (or `EMAIL_USER`) to the mailbox that authorized the refresh token. Omit `EMAIL_HOST_PASSWORD` and `SENDGRID_API_KEY`. Settings use `apps.emails.smtp_oauth2.GmailOAuth2SMTPBackend` (refresh token → access token, then `AUTH XOAUTH2` on `smtp.gmail.com` after `STARTTLS`, same idea as raw `smtplib`). Optional `GMAIL_SMTP_OAUTH_CLIENT_ID` / `GMAIL_SMTP_OAUTH_CLIENT_SECRET` / `GMAIL_SMTP_OAUTH_REFRESH_TOKEN` if the mail sender uses a different OAuth client than social login.
- **Production (SMTP + app password)**: Set `EMAIL_HOST`, `EMAIL_HOST_USER` (or alias `EMAIL_USER`), and `EMAIL_HOST_PASSWORD` (Gmail requires an [App Password](https://support.google.com/accounts/answer/185833) if 2-Step Verification is on). Leave `EMAIL_BACKEND` unset or set to `django.core.mail.backends.smtp.EmailBackend`. Typical Gmail: `EMAIL_HOST=smtp.gmail.com`, `EMAIL_PORT=587`, `EMAIL_USE_TLS=true`, `EMAIL_USE_SSL=false`. If `GOOGLE_REFRESH_TOKEN` + client id/secret + user are all set, XOAUTH2 is chosen instead of the password backend (unset the refresh token to force app-password SMTP).

**IMAP vs SMTP:** Values like `IMAP_HOST=imap.gmail.com` / `IMAP_PORT=993` are for **reading** mail in Outlook or Thunderbird. Django only **sends** mail via SMTP (or SendGrid). You can keep IMAP variables in `.env` for documentation; they are loaded in settings but not used by the mailer.

## Where to configure

Put all values in **`skyline_booking/.env`** at the repo root (same file `config/settings.py` loads via `python-dotenv`). Restart the Django process after changes. Never commit real passwords.

## Settings (.env)

| Variable | Description |
|----------|-------------|
| `DEFAULT_FROM_EMAIL` | “From” address customers see |
| `SERVER_EMAIL` | Default reply-to if `EMAIL_PUBLIC_CONTACT` is unset |
| `EMAIL_PUBLIC_CONTACT` | Shown in templates as support mailto / footer |
| `EMAIL_BACKEND` | Override (e.g. console in dev). If unset and SMTP credentials + host are set, SMTP is used automatically. |
| `SENDGRID_API_KEY` | When set, SendGrid backend is used (overrides SMTP / Gmail OAuth). |
| `GOOGLE_REFRESH_TOKEN` | With `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `EMAIL_HOST_USER`, selects Gmail **XOAUTH2** SMTP (`GmailOAuth2SMTPBackend`). Token must include Gmail send scope. |
| `GMAIL_SMTP_OAUTH_CLIENT_ID`, `GMAIL_SMTP_OAUTH_CLIENT_SECRET`, `GMAIL_SMTP_OAUTH_REFRESH_TOKEN` | Optional overrides if mail uses a different OAuth client than `GOOGLE_*`. |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_USE_SSL`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | Standard SMTP (optional `EMAIL_USER` is treated as `EMAIL_HOST_USER`). |
| `CONTACT_ADMIN_EMAIL` | Comma-separated inbox(es) that receive **new contact form** alerts from `POST /api/contact/`. |
| `EMAIL_COMPANY_NAME`, `EMAIL_COMPANY_TAGLINE`, `EMAIL_COMPANY_ADDRESS` | Branding in HTML templates |
| `EMAIL_COMPANY_DESCRIPTION` | Short “about us” blurb at the top of customer emails (plain text; `\n` for line breaks). |
| `EMAIL_BRAND_LOGO_URL` | Optional **https** URL to a horizontal logo image in emails (host it on your site or CDN). |
| `EMAIL_INTERNAL_ALERTS` | Comma-separated ops inboxes for **internal** alerts (e.g. new room in catalog). Empty = skip those. |
| `EMAIL_NOTIFY_BOOKING_UPDATES` | `true`/`false` — when `true`, staff updates to reservations queue a “reservation updated” email. |
| `EMAIL_INTERNAL_ROOM_UPDATES` | `true`/`false` — when `true`, admin **PATCH** on a room emails `EMAIL_INTERNAL_ALERTS` with a **field diff** (skipped if nothing meaningful changed). |
| `EMAIL_ADMIN_BCC` | Comma-separated BCC on transactional sends (optional) |
| `CANCELLATION_POLICY_URL` | Link for cancellation policy in templates |
| `FRONTEND_URL` | Base URL for review link, reset password, website link in footer, etc. |

## Email templates

Location: `apps/emails/templates/emails/`

| Template | Trigger | Main context variables |
|----------|---------|------------------------|
| `welcome_email.html` | User registration | `user_name`, `user_email` |
| `email_verification.html` | After registration (verify email) | `user_name`, `verify_url` |
| `booking_confirmation.html` | Logged-in user booking created | `user_name`, `booking_reference`, `room_number`, `room_type`, `check_in_date`, `check_out_date`, `total_price`, `guest_count`, `nights` |
| `guest_booking_confirmation.html` | Guest checkout booking created | same as confirmation + `register_link`, `newsletter_subscribed`, `room_name` |
| `booking_updated.html` | Staff PATCH reservation (public or admin) | snapshot fields + optional `change_summary` |
| `booking_confirmed.html` | Admin confirms reservation (status or staff confirm) | snapshot fields |
| `payment_receipt.html` | Payment successful | `user_name`, `booking_reference`, `room_number`, `check_in_date`, `check_out_date`, `total_price`, `transaction_id`, `payment_method` |
| `booking_reminder.html` | 24h before check-in (Beat) | `user_name`, `booking_reference`, `room_number`, `check_in_date`, `check_out_date` |
| `checkout_thankyou.html` | Check-out date (Beat) | `user_name`, `booking_reference`, `room_number`, `check_out_date`, `review_url` |
| `password_reset.html` | Password reset request | `user_name`, `reset_link`, `is_booking_com_import` (true for Booking.com–imported guest accounts; shows OTA-specific copy) |
| `booking_cancellation.html` | Customer or admin cancel / refund | `user_name`, `booking_reference`, `room_number`, `check_in_date`, `check_out_date`, `refund_amount` |
| `contact_notification.html` | New `POST /api/contact/` (to admins) | `name`, `email`, `phone`, `subject`, `message` |
| `contact_acknowledgment.html` | After successful contact form submit | `name`, `subject` (plus base context) |
| `internal_room_catalog.html` | New/updated room in admin (ops only) | `event`, `room_number`, `room_name`, `room_type`, `floor_number`, `rate`, `frontend_url`, `change_summary` (updates) |
| `product_announcement.html` | Super-admin maintenance / product broadcast | `email_headline`, `body_text` — customers with `User.product_announcement_opt_in` only |

### Product / maintenance broadcast (opt-in)

- **Who receives mail:** Active **Customer** users with **`product_announcement_opt_in=True`** (set at register, on booking payload `product_announcement_opt_in`, or `PATCH /api/accounts/me/`).
- **Send:** `POST /api/admin/communications/product-announcement/` with JSON `subject`, `message`, optional `headline` — **super_admin only**; requires a Celery worker.
- **Migrate:** `python manage.py migrate` adds `users.product_announcement_opt_in`.

All customer-facing templates receive base context: `hotel_name`, `hotel_contact`, `hotel_address`, `company_tagline`, `company_description`, `brand_logo_url`, `reply_to`, `cancellation_policy_url`, `review_url`, `frontend_url`.

## Celery tasks (`apps.emails.tasks`)

| Task | Trigger | Celery Beat |
|------|---------|-------------|
| `send_welcome_email(user_id)` | After registration | — |
| `send_verification_email` (`accounts.tasks`) | After registration | — (calls `send_verification_link_email` → HTML) |
| `send_booking_confirmation(booking_id)` | Booking created (logged-in path) | — |
| `send_guest_booking_confirmation(booking_id)` | Guest booking created | — |
| `send_booking_updated(booking_id, change_summary="")` | Staff updates reservation | — |
| `send_booking_confirmed(booking_id)` | Admin confirms reservation | — |
| `send_payment_receipt(booking_id, payment_id=None)` | Payment successful | — |
| `send_booking_reminder()` | — | Daily (e.g. 9 AM) |
| `send_checkout_thankyou()` | — | Daily (e.g. 10 AM) |
| `send_password_reset(user_id, reset_link, is_booking_com_import=False)` | Password reset: loads user, sends HTML via `apps.emails.services.send_password_reset` (template `password_reset.html`). | — |
| `send_booking_cancellation(booking_id, refund_amount=None)` | Booking cancelled / admin refund | — |
| `send_internal_room_catalog(room_id, event="created", change_summary="")` | Admin creates or **updates** a room | — (skipped if `EMAIL_INTERNAL_ALERTS` empty; updates only if diff non-empty and `EMAIL_INTERNAL_ROOM_UPDATES`) |
| `broadcast_product_announcement(subject, message, headline="")` | Super-admin broadcast | — |

### Accounts mail entrypoints (`apps.accounts.tasks`)

| Task | Role |
|------|------|
| `send_password_reset_email(user_id, token, is_booking_com_import=None)` | Used by `/api/auth/forgot-password/` and by the Booking.com import login path. Builds the reset URL (`PASSWORD_RESET_URL` or `FRONTEND_URL` + `?token=…`), then queues `apps.emails.tasks.send_password_reset`. If `is_booking_com_import` is `None`, it is derived from `user.auth_provider == booking_com` so `password_reset.html` can show Booking.com–specific copy. |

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

## Gmail / Google Workspace (XOAUTH2 — recommended if you already use refresh tokens)

1. In [Google Cloud Console](https://console.cloud.google.com/) create OAuth **Desktop** or **Web** credentials (Desktop is easier for a one-time refresh token).
2. Add OAuth consent; scope **`https://mail.google.com/`** (or `https://www.googleapis.com/auth/gmail.send` for send-only).
3. Run a small OAuth script or use Google’s OAuth Playground to authorize the **same** Google Workspace user as `EMAIL_HOST_USER` and capture `refresh_token`.
4. In `.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `EMAIL_USER=info@skylineegypttours.com` (or `EMAIL_HOST_USER`), `EMAIL_PORT=587`, `EMAIL_USE_TLS=true`. Leave `EMAIL_HOST` empty or `smtp.gmail.com`; leave `EMAIL_HOST_PASSWORD` unset; do not set `SENDGRID_API_KEY` unless you intend SendGrid.
5. Restart Django. Outbound mail uses the same `AUTH XOAUTH2` + `STARTTLS` pattern as a manual `smtplib` client.

## Gmail / Google Workspace (SMTP + app password)

1. Enable 2-Step Verification on the Google account (if required for App Passwords).
2. Create an **App Password** (Security → App passwords) and use it as `EMAIL_HOST_PASSWORD` (not your normal login password).
3. In `.env` set `EMAIL_HOST=smtp.gmail.com`, `EMAIL_PORT=587`, `EMAIL_USE_TLS=true`, `EMAIL_HOST_USER=info@skylineegypttours.com`, `DEFAULT_FROM_EMAIL` / `SERVER_EMAIL` to the same or an alias, and `CONTACT_ADMIN_EMAIL` to the inbox that should receive contact form copies. **Unset** `GOOGLE_REFRESH_TOKEN` if you want this path instead of XOAUTH2.
4. Remove or comment `EMAIL_BACKEND=console` in production so SMTP is selected automatically when host + user + password are present.

## SendGrid setup

1. Create a SendGrid account and obtain an API key (Mail Send > API Keys).
2. Add to `.env`: `SENDGRID_API_KEY=SG.xxx`
3. Verify sender (e.g. `info@skylineegypttours.com`) in SendGrid Sender Authentication.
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
