"""
Payments API — Transaction* viewsets, PaymentViewSet, webhook.
"""
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import status, viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.filters import OrderingFilter
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import UserRole
from apps.bookings.models import PaymentStatus as ReservationPaymentStatus
from apps.bookings.models import Reservation
from apps.core.authentication import OptionalJWTAuthentication
from apps.core.permissions import (
    RoleBasedPermission,
    _user_role,
    staff_may_access_all_reservations,
)

from .filters import TransactionLogFilter
from .models import Payment, TransactionLog, TransactionSource, TransactionType
from .payment_service import (
    create_payment,
    handle_webhook,
    process_refund,
    verify_payment,
    verify_webhook_signature,
)
from .serializers import (
    CreateLedgerPaymentSerializer,
    PaymentCreateSerializer,
    PaymentSerializer,
    TransactionLogSerializer,
    TransactionSourceSerializer,
    TransactionTypeSerializer,
)


def api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


def _user_display_name(user) -> str:
    parts = [(user.first_name or "").strip(), (user.last_name or "").strip()]
    return " ".join(p for p in parts if p).strip() or (getattr(user, "email", None) or str(user.pk))


def _payment_transaction_type():
    return (
        TransactionType.objects.filter(pk=1).first()
        or TransactionType.objects.filter(type__iexact="payment").first()
        or TransactionType.objects.filter(type__iexact="Payment").first()
    )


@api_view(["POST"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([IsAuthenticated])
def create_payment(request):
    """
    Record a completed ledger payment (transactions_log). ``actually_paid`` may be updated
    by DB trigger; reservation is auto-confirmed when fully paid.
    """
    ser = CreateLedgerPaymentSerializer(data=request.data)
    if not ser.is_valid():
        return Response(
            {"success": False, "errors": ser.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )
    data = ser.validated_data
    user = request.user
    tt = _payment_transaction_type()
    if tt is None:
        return Response(
            {"success": False, "error": "Payment transaction type is not configured."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    ts = None
    ts_id = data.get("transaction_source_id")
    if ts_id is not None:
        ts = TransactionSource.objects.filter(pk=ts_id).first()
        if ts is None:
            return Response(
                {"success": False, "error": "Invalid transaction_source_id."},
                status=status.HTTP_400_BAD_REQUEST,
            )
    rid = data["reservation_id"]
    amount = data["amount"]
    if not isinstance(amount, Decimal):
        amount = Decimal(str(amount))
    with transaction.atomic():
        reservation = get_object_or_404(
            Reservation.objects.select_for_update().select_related("user"), pk=rid
        )
        allowed = (
            reservation.user_id == user.id
            or getattr(user, "is_staff", False)
            or staff_may_access_all_reservations(user)
        )
        if not allowed:
            return Response(
                {"success": False, "error": "You cannot record payment for this reservation."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if reservation.canceled:
            return Response(
                {"success": False, "error": "Reservation is canceled."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        outstanding = (reservation.total_payment or Decimal("0")) - (
            reservation.actually_paid or Decimal("0")
        )
        if outstanding <= 0:
            return Response(
                {"success": False, "error": "No outstanding balance."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if amount > outstanding:
            return Response(
                {
                    "success": False,
                    "error": f"Payment amount exceeds outstanding balance ({outstanding})",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        txn = TransactionLog.objects.create(
            reservation=reservation,
            transaction_type=tt,
            transaction_source=ts,
            amount=amount,
            payment_method=(data.get("payment_method") or "").strip() or None,
            payment_reference=(data.get("payment_reference") or "").strip() or None,
            transaction_status="completed",
            notes=(data.get("notes") or "").strip() or None,
            processed_by=user,
            processed_at=timezone.now(),
            created_by=_user_display_name(user)[:100],
        )
        reservation.refresh_from_db()
        if reservation.actually_paid >= reservation.total_payment and not reservation.confirmed:
            reservation.confirmed = True
            reservation.confirmation_date = timezone.now()
            reservation.confirmed_by = _user_display_name(user)[:100]
            reservation.save(
                update_fields=["confirmed", "confirmation_date", "confirmed_by"]
            )
    out = TransactionLogSerializer(
        TransactionLog.objects.select_related(
            "reservation", "transaction_type", "transaction_source", "processed_by"
        ).get(pk=txn.pk)
    ).data
    return Response(
        {
            "success": True,
            "data": out,
            "message": "Payment processed successfully",
        },
        status=status.HTTP_201_CREATED,
    )


class TransactionTypeViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = TransactionType.objects.all().order_by("type")
    serializer_class = TransactionTypeSerializer
    permission_classes = [AllowAny]

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)


class TransactionSourceViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = TransactionSource.objects.all().order_by("source")
    serializer_class = TransactionSourceSerializer
    permission_classes = [AllowAny]

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)


class TransactionLogViewSet(viewsets.ReadOnlyModelViewSet):
    """List/retrieve transactions_log; filters + ordering. Scope: own reservations unless staff."""

    serializer_class = TransactionLogSerializer
    permission_classes = [IsAuthenticated, RoleBasedPermission]
    rbac_resource = "transactions"
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = TransactionLogFilter
    ordering_fields = ["creation_date", "amount", "id"]
    ordering = ["-creation_date"]

    def get_queryset(self):
        qs = TransactionLog.objects.select_related(
            "reservation",
            "transaction_type",
            "transaction_source",
            "processed_by",
        ).order_by("-creation_date")
        user = self.request.user
        r = _user_role(user)
        if r == UserRole.SUPER_ADMIN.value or staff_may_access_all_reservations(user):
            return qs
        return qs.filter(reservation__user_id=user.pk)

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """Gateway payments for the current user's reservations."""

    permission_classes = [IsAuthenticated]
    serializer_class = PaymentSerializer
    lookup_field = "uuid"
    lookup_url_kwarg = "uuid"

    def get_queryset(self):
        return (
            Payment.objects.filter(booking__user=self.request.user)
            .select_related("booking", "booking__room")
            .order_by("-created_at")
        )

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    @action(detail=False, methods=["post"], url_path="create")
    def create_payment_action(self, request):
        ser = PaymentCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        from apps.bookings.models import Reservation

        try:
            reservation = Reservation.objects.get(pk=ser.validated_data["reservation_id"], user=request.user)
        except Reservation.DoesNotExist:
            return api_response(
                success=False,
                data=None,
                message="Reservation not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if reservation.payment_status == ReservationPaymentStatus.PAID:
            return api_response(
                success=False,
                data=None,
                message="Reservation is already paid.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        callback_url = ser.validated_data.get("callback_url") or ""
        payment_method = ser.validated_data.get("payment_method")
        payment, gateway_url = create_payment(
            reservation, callback_url=callback_url or None, payment_method=payment_method
        )
        data = PaymentSerializer(payment).data
        if gateway_url:
            data["gateway_redirect_url"] = gateway_url
        return api_response(
            success=True,
            data=data,
            message="Payment initiated.",
            status_code=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="verify")
    def verify(self, request, uuid=None):
        payment = self.get_object()
        p, ok = verify_payment(payment.transaction_id)
        if p is None:
            return api_response(
                success=False,
                data=None,
                message="Payment not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return api_response(success=True, data=PaymentSerializer(p).data, message="OK", status_code=200)

    @action(detail=True, methods=["post"], url_path="refund")
    def refund(self, request, uuid=None):
        payment = self.get_object()
        amount = request.data.get("amount")
        if amount is not None:
            try:
                amount = float(amount)
            except (TypeError, ValueError):
                return api_response(
                    success=False,
                    data=None,
                    message="Invalid amount.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
        success, message = process_refund(payment.uuid, amount=amount)
        if not success:
            return api_response(
                success=False,
                data=None,
                message=message or "Refund failed.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        payment = Payment.objects.get(pk=payment.pk)
        return api_response(
            success=True,
            data={"payment": PaymentSerializer(payment).data},
            message=message or "Refund processed.",
            status_code=200,
        )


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
            return Response(
                {"success": False, "message": "Invalid or missing webhook signature."},
                status=status.HTTP_403_FORBIDDEN,
            )
        api_key_required = getattr(settings, "PAYMENT_WEBHOOK_API_KEY", "")
        if api_key_required:
            provided = request.META.get("HTTP_X_API_KEY", "") or request.META.get("HTTP_AUTHORIZATION", "").replace(
                "Bearer ", ""
            ).strip()
            if not provided or provided != api_key_required:
                return Response(
                    {"success": False, "message": "Invalid or missing API key."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        payload = request.data if isinstance(request.data, dict) else {}
        payment, ok = handle_webhook(payload)
        if ok:
            return Response(
                {"success": True, "data": {"transaction_id": payment.transaction_id}, "message": "OK"},
                status=status.HTTP_200_OK,
            )
        return Response({"success": True, "message": "ignored"}, status=status.HTTP_200_OK)
