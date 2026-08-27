"""
Bookings app API — ReservationViewSet (CRUD, cancel, confirm, hold, release_hold, payment), holds, reviews.
"""
import logging
from decimal import Decimal

from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.core.authentication import OptionalJWTAuthentication
from apps.core.permissions import RoleBasedPermission, staff_may_access_all_reservations
from apps.core.throttling import BookingCreateRateThrottle
from apps.payments.models import TransactionLog, TransactionSource, TransactionType

from .filters import ReservationFilter
from .models import BookingHold, BookingStatus, PaymentStatus, Platform, Reservation, Review
from .serializers import (
    CancellationPolicySerializer,
    GuestReservationCreateSerializer,
    ReservationCancelSerializer,
    ReservationCreateSerializer,
    ReservationDetailSerializer,
    ReservationHoldRecordSerializer,
    ReservationHoldSerializer,
    ReservationListSerializer,
    ReservationQuickCreateSerializer,
    ReservationSerializer,
    ReservationStaffSerializer,
    ReviewSerializer,
)

logger = logging.getLogger("request")

# Backward compatibility alias
Booking = Reservation


class ReservationPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100


def api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


def _safe_enqueue_booking_confirmation_email(reservation):
    """Queue Celery email; broker misconfig must not turn a successful DB create into HTTP 500."""
    try:
        from apps.emails.tasks import send_booking_confirmation, send_guest_booking_confirmation

        if reservation.is_guest:
            send_guest_booking_confirmation.delay(reservation.id)
        else:
            send_booking_confirmation.delay(reservation.id)
    except Exception as exc:
        logger.warning(
            "booking_confirmation_email_enqueue_failed reservation_id=%s err=%s",
            reservation.id,
            exc,
            exc_info=True,
        )


def _safe_send_new_booking_notification(reservation):
    try:
        from apps.bookings.signals_ws import send_new_booking_notification

        send_new_booking_notification(reservation)
    except Exception as exc:
        logger.warning(
            "send_new_booking_notification_failed reservation_id=%s err=%s",
            reservation.id,
            exc,
            exc_info=True,
        )


def _reservation_detail_qs():
    return Reservation.objects.select_related(
        "user", "room", "room__room_type", "room__room_status", "platform", "cancelation_reason"
    ).prefetch_related("transaction_logs")


@api_view(["POST"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([AllowAny])
def create_reservation(request):
    """
    Guest-friendly create with explicit totals (overlap check).
    Staff may pass user_id; authenticated customers are bound to their user.
    """
    ser = ReservationQuickCreateSerializer(data=request.data)
    if not ser.is_valid():
        return Response(
            {"success": False, "errors": ser.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )
    data = ser.validated_data
    room = data["room"]
    check_in = data["check_in"]
    check_out = data["check_out"]
    if Reservation.objects.filter(
        room=room,
        check_in__lt=check_out,
        check_out__gt=check_in,
        canceled=False,
    ).exists():
        return Response(
            {
                "success": False,
                "error": "Room is not available for selected dates",
            },
            status=status.HTTP_400_BAD_REQUEST,
        )
    from django.contrib.auth import get_user_model

    User = get_user_model()
    user = None
    u = getattr(request, "user", None)
    if u and u.is_authenticated:
        if getattr(u, "is_staff", False):
            uid = data.get("user_id")
            if uid is not None:
                user = User.objects.filter(pk=uid).first()
        else:
            user = u
    platform = None
    pid = data.get("platform_id")
    if pid is not None:
        platform = Platform.objects.filter(pk=pid).first()
    reservation = Reservation.objects.create(
        user=user,
        room=room,
        platform=platform,
        check_in=check_in,
        check_out=check_out,
        total_payment=data["total_payment"],
        actually_paid=Decimal("0"),
        confirmed=False,
        notes=(data.get("notes") or "").strip() or None,
    )
    logger.info(
        "reservation_create_success",
        extra={
            "reservation_id": reservation.id,
            "path": request.path,
            "is_guest": reservation.is_guest,
            "user_id": reservation.user_id,
            "guest_email": getattr(reservation.user, "email", None)
            if reservation.user_id
            else None,
            "ip": request.META.get("REMOTE_ADDR"),
        },
    )
    _safe_enqueue_booking_confirmation_email(reservation)
    _safe_send_new_booking_notification(reservation)

    out = ReservationSerializer(
        _reservation_detail_qs().get(pk=reservation.pk)
    ).data
    return Response(
        {
            "success": True,
            "data": out,
            "message": "Reservation created successfully",
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([IsAuthenticated])
def cancel_reservation(request, pk):
    """Cancel by id; refund policy + negative TransactionLog row (aligned with schema)."""
    try:
        reservation = Reservation.objects.select_related("user").get(pk=pk)
    except Reservation.DoesNotExist:
        return Response(
            {"success": False, "error": "Reservation not found"},
            status=status.HTTP_404_NOT_FOUND,
        )
    u = request.user
    if not getattr(u, "is_staff", False) and reservation.user_id != u.id:
        return Response(
            {
                "success": False,
                "error": "You can only cancel your own reservations",
            },
            status=status.HTTP_403_FORBIDDEN,
        )
    if reservation.canceled:
        return Response(
            {"success": False, "error": "Reservation is already canceled"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    refund_info = CancellationPolicySerializer.get_refund_for_reservation(reservation)
    refund_amount = refund_info["refund_amount"]
    if not isinstance(refund_amount, Decimal):
        refund_amount = Decimal(str(refund_amount))
    pct_decimal = refund_amount / reservation.total_payment if reservation.total_payment else Decimal("0")
    refund_rate = float(pct_decimal.quantize(Decimal("0.0001")))
    note = (request.data.get("cancelation_note") or "").strip()[:2000]
    parts = [(u.first_name or "").strip(), (u.last_name or "").strip()]
    canceled_by = " ".join(p for p in parts if p).strip() or (getattr(u, "email", None) or str(u.pk))
    reservation.canceled = True
    reservation.cancelation_date = timezone.now()
    reservation.canceled_by = canceled_by[:100]
    if note:
        reservation.cancelation_note = note
    reservation.save(
        update_fields=[
            "canceled",
            "cancelation_date",
            "canceled_by",
            "cancelation_note",
        ]
    )
    if refund_amount > 0:
        tt = TransactionType.objects.filter(type__iexact="Refund").first()
        if tt is None:
            tt = TransactionType.objects.filter(pk=2).first()
        ts = TransactionSource.objects.filter(pk=4).first() or TransactionSource.objects.order_by("id").first()
        if tt is not None and ts is not None:
            TransactionLog.objects.create(
                reservation=reservation,
                transaction_type=tt,
                transaction_source=ts,
                amount=-refund_amount,
                transaction_status="completed",
                notes=f"Refund for canceled reservation {reservation.id}",
                created_by=canceled_by[:100],
            )
    return Response(
        {
            "success": True,
            "data": {
                "reservation_id": reservation.id,
                "refund_amount": float(refund_amount),
                "refund_rate": refund_rate,
            },
            "message": "Reservation canceled successfully",
        },
    )


class ReservationViewSet(viewsets.ModelViewSet):
    """
    List (own), create, retrieve, update (admin), cancel, confirm, hold, release_hold, payment, invoice.
    Query params: reservation_status (alias booking_status), search, date_from, date_to.
    """

    permission_classes = [RoleBasedPermission]
    rbac_resource = "reservations"
    allow_guest = True
    pagination_class = ReservationPagination
    lookup_field = "pk"
    lookup_url_kwarg = "pk"
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = ReservationFilter
    ordering_fields = ["check_in", "check_out", "creation_date", "total_payment", "id"]
    ordering = ["-check_in", "-pk"]

    def get_queryset(self):
        qs = _reservation_detail_qs().order_by("-check_in", "-pk")
        user = self.request.user
        if not getattr(user, "is_authenticated", False):
            return Reservation.objects.none()
        if getattr(user, "is_staff", False):
            return qs
        if staff_may_access_all_reservations(user) and self.action != "list":
            return qs
        return qs.filter(user=user)

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        today = timezone.now().date()
        status_param = (
            self.request.query_params.get("reservation_status", "").strip().lower()
            or self.request.query_params.get("booking_status", "").strip().lower()
        )
        if status_param and status_param != "all":
            if status_param == "upcoming":
                queryset = queryset.filter(
                    canceled=False,
                    confirmed=True,
                    check_in__gte=today,
                )
            elif status_param in ("cancelled", "canceled"):
                queryset = queryset.filter(canceled=True)
            elif status_param == "completed":
                queryset = queryset.filter(canceled=False, confirmed=True, check_out__lt=today)
            elif status_param == "confirmed":
                queryset = queryset.filter(canceled=False, confirmed=True)
        search = self.request.query_params.get("search", "").strip()
        if search:
            q = Q()
            if search.isdigit():
                q |= Q(pk=int(search))
            if search.upper().startswith("RES-"):
                try:
                    num = int(search.split("-", 1)[1].lstrip("0") or "0")
                    q |= Q(pk=num)
                except (ValueError, IndexError):
                    pass
            if q:
                queryset = queryset.filter(q)
        date_from = self.request.query_params.get("date_from", "").strip()
        if date_from:
            queryset = queryset.filter(check_in__gte=date_from)
        date_to = self.request.query_params.get("date_to", "").strip()
        if date_to:
            queryset = queryset.filter(check_out__lte=date_to)
        check_in_start = self.request.query_params.get("check_in_start", "").strip()
        if check_in_start:
            queryset = queryset.filter(check_in__gte=check_in_start)
        check_in_end = self.request.query_params.get("check_in_end", "").strip()
        if check_in_end:
            queryset = queryset.filter(check_in__lte=check_in_end)
        return queryset

    def get_serializer_class(self):
        if self.action == "create":
            user = getattr(self.request, "user", None)
            if not user or not user.is_authenticated:
                return GuestReservationCreateSerializer
            return ReservationCreateSerializer
        if self.action in ("retrieve",):
            return ReservationDetailSerializer
        if self.action in ("update", "partial_update"):
            return ReservationStaffSerializer
        return ReservationListSerializer

    def get_throttles(self):
        if self.action == "create":
            return [BookingCreateRateThrottle()]
        return super().get_throttles()

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data, context={"request": request})
        try:
            ser.is_valid(raise_exception=True)
        except ValidationError:
            logger.warning(
                "reservation_create_validation_failed",
                extra={
                    "path": request.path,
                    "method": request.method,
                    "user_id": getattr(getattr(request, "user", None), "id", None),
                    "is_authenticated": bool(
                        getattr(getattr(request, "user", None), "is_authenticated", False)
                    ),
                    "ip": request.META.get("REMOTE_ADDR"),
                },
            )
            raise
        reservation = ser.save()
        logger.info(
            "reservation_create_success",
            extra={
                "reservation_id": reservation.id,
                "is_guest": reservation.is_guest,
                "user_id": reservation.user_id,
                "guest_email": getattr(reservation.user, "email", None) if reservation.user_id else None,
                "ip": request.META.get("REMOTE_ADDR"),
            },
        )
        _safe_enqueue_booking_confirmation_email(reservation)
        _safe_send_new_booking_notification(reservation)
        return api_response(
            success=True,
            data=ReservationDetailSerializer(reservation).data,
            message="Reservation created. Complete payment to confirm.",
            status_code=status.HTTP_201_CREATED,
        )

    def list(self, request, *args, **kwargs):
        if not request.user.is_authenticated:
            return api_response(success=True, data={"count": 0, "results": []}, message="Authentication required to list reservations.", status_code=200)
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            data = self.paginator.get_paginated_response(serializer.data).data
            return api_response(success=True, data=data, status_code=200)
        serializer = self.get_serializer(queryset, many=True)
        return api_response(success=True, data=serializer.data, status_code=200)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        return api_response(
            success=True,
            data=ReservationDetailSerializer(instance).data,
            status_code=200,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = ReservationStaffSerializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        instance.refresh_from_db()
        if getattr(settings, "EMAIL_NOTIFY_BOOKING_UPDATES", True):
            try:
                from apps.emails.tasks import send_booking_updated

                send_booking_updated.delay(instance.id, "")
            except Exception:
                logger.warning("schedule_booking_updated_email_failed", exc_info=True)
        return api_response(
            success=True,
            data=ReservationDetailSerializer(instance).data,
            message="Reservation updated.",
            status_code=200,
        )

    def partial_update(self, request, *args, **kwargs):
        kwargs["partial"] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return api_response(success=True, data=None, message="Reservation deleted.", status_code=200)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        reservation = self.get_object()
        if reservation.canceled:
            return api_response(
                success=False,
                data=None,
                message="Reservation is already canceled.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        ser = ReservationCancelSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        reason = (ser.validated_data.get("cancelation_reason") or "").strip()[:255]
        refund_info = CancellationPolicySerializer.get_refund_for_reservation(reservation)
        reservation.canceled = True
        reservation.cancelation_date = timezone.now()
        if reason:
            reservation.cancelation_note = reason
        reservation.save(update_fields=["canceled", "cancelation_date", "cancelation_note"])
        if reservation.payment_status == PaymentStatus.PAID and refund_info["refund_amount"] > 0:
            from apps.payments.models import Payment
            from apps.payments.payment_service import process_refund

            success_payment = (
                Payment.objects.filter(booking=reservation, status="success").order_by("-created_at").first()
            )
            if success_payment:
                process_refund(str(success_payment.uuid), amount=refund_info["refund_amount"])
                reservation.refresh_from_db()
        from apps.emails.tasks import send_booking_cancellation
        from apps.bookings.signals_ws import send_booking_status_update, send_room_availability_changed

        send_booking_cancellation.delay(reservation.id, float(refund_info["refund_amount"]))
        send_booking_status_update(reservation, booking_status=BookingStatus.CANCELLED)
        if reservation.room_id:
            send_room_availability_changed(reservation.room.pk, True, "reservation_canceled")
        return api_response(
            success=True,
            data={
                "reservation": ReservationDetailSerializer(reservation).data,
                "refund": refund_info,
            },
            message="Reservation canceled.",
            status_code=200,
        )

    @action(detail=True, methods=["post"], url_path="payment")
    def payment(self, request, pk=None):
        reservation = self.get_object()
        if reservation.payment_status == PaymentStatus.PAID:
            return api_response(
                success=False,
                data=None,
                message="Reservation is already paid.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if reservation.canceled:
            return api_response(
                success=False,
                data=None,
                message="Cannot pay for a canceled reservation.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        from apps.payments.payment_service import create_payment
        from apps.payments.serializers import PaymentSerializer

        callback_url = request.data.get("callback_url") or None
        payment_method = request.data.get("payment_method")
        payment, gateway_url = create_payment(reservation, callback_url=callback_url, payment_method=payment_method)
        data = PaymentSerializer(payment).data
        if gateway_url:
            data["gateway_redirect_url"] = gateway_url
        return api_response(
            success=True,
            data=data,
            message="Payment initiated. Redirect to gateway or poll status.",
            status_code=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="confirm")
    def confirm(self, request, pk=None):
        reservation = self.get_object()
        if reservation.payment_status == PaymentStatus.PAID:
            return api_response(
                success=True,
                data=ReservationDetailSerializer(reservation).data,
                message="Reservation already confirmed.",
                status_code=200,
            )
        transaction_id = request.data.get("transaction_id")
        if not transaction_id:
            return api_response(
                success=False,
                data=None,
                message="transaction_id is required.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        from apps.payments.payment_service import verify_payment
        from apps.bookings.tasks import send_payment_receipt_email

        payment, ok = verify_payment(transaction_id)
        if not ok or not payment or payment.booking_id != reservation.id:
            return api_response(
                success=False,
                data=None,
                message="Payment verification failed or does not match this reservation.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        reservation.refresh_from_db()
        from apps.emails.tasks import send_payment_receipt
        from apps.bookings.signals_ws import send_booking_status_update, send_payment_status_update, send_room_availability_changed

        send_payment_receipt.delay(reservation.id, getattr(payment, "id", None))
        send_booking_status_update(reservation)
        send_payment_status_update(reservation)
        if reservation.room_id:
            send_room_availability_changed(reservation.room.pk, False, "reservation_confirmed")
        return api_response(
            success=True,
            data=ReservationDetailSerializer(reservation).data,
            message="Reservation confirmed.",
            status_code=200,
        )

    @action(detail=True, methods=["post"], url_path="hold")
    def hold(self, request, pk=None):
        """Set reservation hold flag (FinalDB: hold, holding_date, held_by)."""
        reservation = self.get_object()
        ser = ReservationHoldSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        held_by = (ser.validated_data.get("held_by") or "")[:100]
        reservation.hold = True
        reservation.holding_date = timezone.now()
        reservation.held_by = held_by or (request.user.get_username() if request.user.is_authenticated else "")
        reservation.save(update_fields=["hold", "holding_date", "held_by"])
        return api_response(
            success=True,
            data=ReservationDetailSerializer(reservation).data,
            message="Hold applied.",
            status_code=200,
        )

    @action(detail=True, methods=["post"], url_path="release_hold")
    def release_hold(self, request, pk=None):
        reservation = self.get_object()
        reservation.hold = False
        reservation.holding_date = None
        reservation.held_by = ""
        reservation.save(update_fields=["hold", "holding_date", "held_by"])
        return api_response(
            success=True,
            data=ReservationDetailSerializer(reservation).data,
            message="Hold released.",
            status_code=200,
        )

    @action(detail=True, methods=["get"], url_path="invoice")
    def invoice(self, request, pk=None):
        reservation = self.get_object()
        nights = (reservation.check_out - reservation.check_in).days
        invoice_data = {
            "reservation_reference": reservation.booking_reference,
            "check_in": str(reservation.check_in),
            "check_out": str(reservation.check_out),
            "room_number": reservation.room.room_number,
            "total_payment": str(reservation.total_payment),
            "nights": nights,
        }
        return api_response(success=True, data=invoice_data, status_code=200)

    @action(detail=False, methods=["post"], url_path="link-account")
    def link_account(self, request):
        """Link guest reservation to account: { reservation_reference, guest_email }."""
        ref = (request.data.get("reservation_reference") or request.data.get("booking_reference") or "").strip()
        guest_email = (request.data.get("guest_email") or "").strip().lower()
        if not ref or not guest_email:
            return api_response(
                success=False,
                data=None,
                message="reservation_reference and guest_email are required.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        pk = None
        if ref.upper().startswith("RES-"):
            try:
                pk = int(ref.split("-", 1)[1].lstrip("0") or "0")
            except (ValueError, IndexError):
                pk = None
        elif ref.isdigit():
            pk = int(ref)
        reservation = Reservation.objects.filter(pk=pk).select_related("user").first() if pk else None
        if not reservation or not reservation.user_id:
            return api_response(
                success=False,
                data=None,
                message="Guest reservation not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        stored_email = (
            (reservation.guest_email or "").strip().lower()
            or ((reservation.user.email or "").strip().lower() if reservation.user_id else "")
        )
        if stored_email != guest_email:
            return api_response(
                success=False,
                data=None,
                message="Guest email does not match this reservation.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if request.user.email and request.user.email.strip().lower() != guest_email:
            return api_response(
                success=False,
                data=None,
                message="Guest email does not match your account email.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if reservation.user_id != request.user.id:
            if reservation.is_guest_booking and stored_email == request.user.email.strip().lower():
                reservation.user = request.user
                reservation.is_guest_booking = False
                reservation.save(update_fields=["user_id", "notes"])
            else:
                return api_response(
                    success=False,
                    data=None,
                    message="This reservation belongs to another account.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
        elif reservation.is_guest_booking:
            reservation.is_guest_booking = False
            reservation.save(update_fields=["notes"])
        reservation.refresh_from_db()
        return api_response(
            success=True,
            data={
                "linked": True,
                "reservation_reference": reservation.booking_reference,
                "reservation": ReservationDetailSerializer(reservation).data,
            },
            message="Reservation linked to your account.",
            status_code=200,
        )


class ReservationHoldViewSet(viewsets.ModelViewSet):
    """Room hold records (BookingHold): create, list, delete (release)."""

    permission_classes = [IsAuthenticated]
    serializer_class = ReservationHoldRecordSerializer
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        return BookingHold.objects.filter(user=self.request.user).select_related("room")

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        hold = ser.save()
        from apps.bookings.tasks import schedule_hold_expiry

        schedule_hold_expiry.delay(hold.id)
        return api_response(
            success=True,
            data=ReservationHoldRecordSerializer(hold).data,
            message="Hold created. Complete reservation within 10 minutes.",
            status_code=status.HTTP_201_CREATED,
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_active = False
        instance.save(update_fields=["is_active"])
        return api_response(success=True, data=None, message="Hold released.", status_code=200)


class ReviewViewSet(viewsets.ModelViewSet):
    """Reviews for completed reservations."""

    permission_classes = [IsAuthenticated]
    serializer_class = ReviewSerializer
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return Review.objects.filter(booking__user=self.request.user).select_related("booking", "booking__room")

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        review = ser.save()
        review.verified = True
        review.save(update_fields=["verified"])
        return api_response(
            success=True,
            data=ReviewSerializer(review).data,
            message="Review submitted.",
            status_code=status.HTTP_201_CREATED,
        )


# Backward compatibility
BookingViewSet = ReservationViewSet
BookingHoldViewSet = ReservationHoldViewSet
