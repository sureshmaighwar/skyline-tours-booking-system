"""
PaymentService - Skyline payment gateway integration.
create_payment, verify_payment, process_refund, webhook handler.
"""
import hashlib
import hmac
import json
import logging
import uuid as uuid_lib
from django.conf import settings
from django.urls import reverse

logger = logging.getLogger(__name__)

GATEWAY_BASE_URL = getattr(settings, "PAYMENT_GATEWAY_URL", "https://api.skyline-payment.example/v1")
GATEWAY_API_KEY = getattr(settings, "PAYMENT_GATEWAY_API_KEY", "")
CALLBACK_BASE = getattr(settings, "PAYMENT_CALLBACK_BASE_URL", "http://localhost:8000")
WEBHOOK_SECRET = getattr(settings, "PAYMENT_WEBHOOK_SECRET", "")


def verify_webhook_signature(body: bytes, signature_header: str, secret: str) -> bool:
    """
    Verify HMAC-SHA256 webhook signature.
    Expects header X-Webhook-Signature: sha256=<hex_digest> or just <hex_digest>.
    """
    if not secret or not body:
        return not secret  # If no secret configured, allow (dev)
    if not signature_header:
        return False
    sig = signature_header.strip()
    if sig.startswith("sha256="):
        sig = sig.removeprefix("sha256=").strip()
    expected = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)


def _generate_transaction_id():
    return f"TXN-{uuid_lib.uuid4().hex[:16].upper()}"


def _gateway_request(method: str, path: str, json_body: dict = None) -> tuple[bool, dict]:
    """Call Skyline payment gateway; returns (success, data)."""
    import urllib.request
    import json
    url = f"{GATEWAY_BASE_URL.rstrip('/')}/{path}"
    data = json.dumps(json_body).encode("utf-8") if json_body else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if GATEWAY_API_KEY:
        req.add_header("Authorization", f"Bearer {GATEWAY_API_KEY}")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return True, json.loads(resp.read().decode())
    except Exception as e:
        logger.exception("Gateway request failed: %s", e)
        return False, {"error": str(e)}


def create_payment(booking, callback_url: str = None, payment_method: str = None):
    """
    Create payment with gateway; create Payment record and return (payment, gateway_url or None).
    callback_url: optional override; default is built from CALLBACK_BASE + webhook path.
    payment_method: optional; one of PaymentMethod values; default CREDIT_CARD.
    """
    from .models import Payment, PaymentMethod, PaymentStatus
    amount = booking.total_price
    transaction_id = _generate_transaction_id()
    method = payment_method or PaymentMethod.CREDIT_CARD
    callback = callback_url or f"{CALLBACK_BASE.rstrip('/')}{reverse('payments:webhook')}"
    ok, data = _gateway_request("POST", "payments", {
        "amount": str(amount),
        "currency": "USD",
        "reference": booking.booking_reference,
        "transaction_id": transaction_id,
        "callback_url": callback,
        "metadata": {"booking_id": str(booking.pk)},
    })
    payment = Payment.objects.create(
        booking=booking,
        amount=amount,
        payment_method=method,
        transaction_id=transaction_id,
        status=PaymentStatus.PENDING,
        gateway_response=data if ok else {"error": data.get("error", "Create failed")},
    )
    if ok and data.get("payment_url"):
        return payment, data.get("payment_url")
    return payment, None


def verify_payment(transaction_id: str):
    """
    Verify payment status with gateway; update Payment and Booking if success.
    Returns (payment, success).
    """
    from django.utils import timezone as dj_tz
    from .models import Payment, PaymentStatus
    try:
        payment = Payment.objects.select_related("booking").get(transaction_id=transaction_id)
    except Payment.DoesNotExist:
        return None, False
    ok, data = _gateway_request("GET", f"payments/verify/{transaction_id}")
    if ok and data.get("status") == "success":
        payment.status = PaymentStatus.SUCCESS
        payment.gateway_response = {**payment.gateway_response, "verified": data}
        payment.save(update_fields=["status", "gateway_response", "updated_at"])
        booking = payment.booking
        booking.actually_paid = booking.total_payment
        booking.confirmed = True
        if not booking.confirmation_date:
            booking.confirmation_date = dj_tz.now()
        booking.save(update_fields=["actually_paid", "confirmed", "confirmation_date"])
        try:
            from apps.bookings.tasks import send_payment_receipt_email
            send_payment_receipt_email.delay(payment.booking_id)
        except Exception:
            pass
        return payment, True
    if ok and data.get("status") == "failed":
        payment.status = PaymentStatus.FAILED
        payment.gateway_response = {**payment.gateway_response, "verified": data}
        payment.save(update_fields=["status", "gateway_response", "updated_at"])
    return payment, False


def process_refund(payment_id, amount=None):
    """
    Process refund via gateway. payment_id can be UUID or PK; amount optional (default full).
    Returns (success, message).
    """
    from .models import Payment, PaymentStatus
    try:
        if isinstance(payment_id, str) and len(payment_id) == 36:
            payment = Payment.objects.select_related("booking").get(uuid=payment_id)
        else:
            payment = Payment.objects.select_related("booking").get(pk=payment_id)
    except Payment.DoesNotExist:
        return False, "Payment not found"
    if payment.status != PaymentStatus.SUCCESS:
        return False, "Only successful payments can be refunded"
    refund_amount = amount or payment.amount
    if refund_amount > payment.amount:
        return False, "Refund amount exceeds payment"
    ok, data = _gateway_request("POST", "refunds", {
        "transaction_id": payment.transaction_id,
        "amount": str(refund_amount),
    })
    if ok and data.get("refund_id"):
        from decimal import Decimal
        payment.gateway_response = {**payment.gateway_response, "refund": data}
        booking = payment.booking
        booking.actually_paid = max(Decimal("0"), booking.actually_paid - refund_amount)
        booking.save(update_fields=["actually_paid"])
        if refund_amount >= payment.amount:
            payment.status = PaymentStatus.REFUNDED
        payment.save(update_fields=["gateway_response", "status", "updated_at"])
        return True, "Refund initiated"
    return False, data.get("error", "Refund failed")


def handle_webhook(payload: dict):
    """
    Webhook handler for payment confirmation from gateway.
    Expects payload with transaction_id and status. Returns (payment or None, success).
    Signature verification is done in the view using verify_webhook_signature.
    """
    transaction_id = payload.get("transaction_id") or payload.get("reference_id")
    if not transaction_id:
        return None, False
    return verify_payment(transaction_id)
