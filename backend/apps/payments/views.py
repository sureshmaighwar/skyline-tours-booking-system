"""
Payments API - PaymentViewSet and webhook view.
"""
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import Payment
from .serializers import PaymentSerializer, PaymentCreateSerializer
from .payment_service import create_payment, verify_payment, process_refund, handle_webhook, verify_webhook_signature
from django.conf import settings


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """
    List and retrieve payments for the current user's bookings.
    Create payment (initiate gateway) via custom action.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = PaymentSerializer
    lookup_field = "uuid"
    lookup_url_kwarg = "uuid"

    def get_queryset(self):
        return Payment.objects.filter(booking__user=self.request.user).select_related("booking", "booking__room").order_by("-created_at")

    @action(detail=False, methods=["post"], url_path="create")
    def create_payment_action(self, request):
        """Initiate payment for a booking; returns payment + optional gateway redirect URL."""
        ser = PaymentCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        from apps.bookings.models import Booking
        try:
            booking = Booking.objects.get(uuid=ser.validated_data["booking_uuid"], user=request.user)
        except Booking.DoesNotExist:
            return Response({"detail": "Booking not found."}, status=status.HTTP_404_NOT_FOUND)
        if booking.payment_status == "paid":
            return Response({"detail": "Booking is already paid."}, status=status.HTTP_400_BAD_REQUEST)
        callback_url = ser.validated_data.get("callback_url") or ""
        payment_method = ser.validated_data.get("payment_method")
        payment, gateway_url = create_payment(booking, callback_url=callback_url or None, payment_method=payment_method)
        data = PaymentSerializer(payment).data
        if gateway_url:
            data["gateway_redirect_url"] = gateway_url
        return Response(data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="verify")
    def verify(self, request, uuid=None):
        """Verify payment status with gateway and update local state."""
        payment = self.get_object()
        p, success = verify_payment(payment.transaction_id)
        if p is None:
            return Response({"detail": "Payment not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(PaymentSerializer(p).data)

    @action(detail=True, methods=["post"], url_path="refund")
    def refund(self, request, uuid=None):
        """Request refund (full or partial). Body: optional "amount"."""
        payment = self.get_object()
        amount = request.data.get("amount")
        if amount is not None:
            try:
                amount = float(amount)
            except (TypeError, ValueError):
                return Response({"detail": "Invalid amount."}, status=status.HTTP_400_BAD_REQUEST)
        success, message = process_refund(payment.uuid, amount=amount)
        if not success:
            return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)
        payment = Payment.objects.get(pk=payment.pk)
        return Response({"detail": message, "payment": PaymentSerializer(payment).data})


# Webhook is called by gateway; verify HMAC when PAYMENT_WEBHOOK_SECRET is set; optional X-API-Key
@method_decorator(csrf_exempt, name="dispatch")
@method_decorator(require_http_methods(["POST"]), name="dispatch")
class PaymentWebhookView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        body = getattr(request, "body", b"") or b""
        if isinstance(body, str):
            body = body.encode("utf-8")
        signature = request.META.get("HTTP_X_WEBHOOK_SIGNATURE", "")
        webhook_secret = getattr(settings, "PAYMENT_WEBHOOK_SECRET", "") or ""
        if not verify_webhook_signature(body, signature, webhook_secret):
            return Response({"status": "forbidden", "detail": "Invalid or missing webhook signature."}, status=status.HTTP_403_FORBIDDEN)
        api_key_required = getattr(settings, "PAYMENT_WEBHOOK_API_KEY", "")
        if api_key_required:
            provided = request.META.get("HTTP_X_API_KEY", "") or request.META.get("HTTP_AUTHORIZATION", "").replace("Bearer ", "").strip()
            if not provided or provided != api_key_required:
                return Response({"status": "forbidden", "detail": "Invalid or missing API key."}, status=status.HTTP_403_FORBIDDEN)
        payload = request.data if isinstance(request.data, dict) else {}
        payment, success = handle_webhook(payload)
        if success:
            return Response({"status": "ok", "transaction_id": payment.transaction_id}, status=status.HTTP_200_OK)
        return Response({"status": "ignored"}, status=status.HTTP_200_OK)
