# Payments app

Payment records and Skyline payment gateway integration: create payment, verify, refund, and webhook handling. Celery for timeout and reminder emails.

---

## Models

| Model | Description |
|-------|-------------|
| **Payment** | `uuid`, `booking` (FK), `amount`, `payment_method` (PaymentMethod), `transaction_id` (unique), `status` (PaymentStatus), `gateway_response` (JSONField), `created_at`, `updated_at`. |

**PaymentMethod:** credit_card, paypal, cash_on_arrival. **PaymentStatus:** pending, success, failed, refunded.

---

## API (prefix: `/api/transactions/`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `create/` | Record a completed **ledger** payment (`CreateLedgerPaymentSerializer`; updates reservation payment state) |
| GET | `payments/` | List current user's gateway payments |
| GET | `payments/<uuid>/` | Retrieve payment |
| POST | `payments/create/` | Initiate gateway payment (body: `reservation_id`, optional `callback_url`, `payment_method`); returns payment + optional `gateway_redirect_url` |
| POST | `payments/<uuid>/verify/` | Verify with gateway and update Payment / reservation |
| POST | `payments/<uuid>/refund/` | Refund (body: optional `amount`) |
| GET | `logs/`, `types/`, `sources/` | Transaction metadata (read-only viewsets) |
| POST | `webhook/` | Gateway webhook (AllowAny, CSRF exempt) |

---

## PaymentService (`payment_service.py`)

- **create_payment(booking, callback_url=None, payment_method=None)** — Creates Payment, calls gateway; returns (payment, gateway_url or None).
- **verify_payment(transaction_id)** — Verifies with gateway; updates Payment and Booking.payment_status on success.
- **process_refund(payment_id, amount=None)** — Processes refund via gateway; payment_id can be UUID or PK.
- **handle_webhook(payload)** — Handles gateway confirmation (e.g. by transaction_id); calls verify_payment.

---

## Celery tasks

- **handle_payment_timeout** — Marks pending payments older than `PAYMENT_PENDING_TIMEOUT_MINUTES` as failed (Beat: every 5 min).
- **process_refund_task(payment_id, amount=None)** — Async wrapper for process_refund.
- **send_payment_reminder_emails** — For confirmed bookings with pending payment and check-in within 3 days (Beat: daily).

---

## Key files

- **views.py** — PaymentViewSet (read-only + create/verify/refund actions), PaymentWebhookView.
- **serializers.py** — PaymentSerializer, PaymentCreateSerializer.
- **payment_service.py** — Gateway HTTP calls and business logic.
- **tasks.py** — Timeout, refund task, reminder emails.

Settings: `PAYMENT_GATEWAY_URL`, `PAYMENT_GATEWAY_API_KEY`, `PAYMENT_CALLBACK_BASE_URL`, `PAYMENT_PENDING_TIMEOUT_MINUTES`.
