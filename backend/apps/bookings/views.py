"""
Bookings app API - BookingViewSet (CRUD, cancel, payment, confirm, invoice), Hold, Review.
"""
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination

from .models import Booking, BookingHold, Review, BookingStatus, PaymentStatus
from .serializers import (
    BookingListSerializer,
    BookingDetailSerializer,
    BookingCreateSerializer,
    BookingHoldSerializer,
    ReviewSerializer,
    CancellationSerializer,
)
from .permissions import IsBookingOwner, IsAdminOrManager


class BookingPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100


def api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


class BookingViewSet(viewsets.ModelViewSet):
    """
    List (own), create, retrieve, update (admin), cancel, payment, confirm, invoice.
    Query params: booking_status (confirmed|cancelled|completed|upcoming), search, date_from, date_to.
    """
    permission_classes = [IsAuthenticated]
    pagination_class = BookingPagination
    lookup_field = "uuid"
    lookup_url_kwarg = "uuid"

    def get_queryset(self):
        qs = Booking.objects.filter(user=self.request.user).select_related(
            "room", "room__room_type"
        ).prefetch_related("room__amenities")
        return qs

    def filter_queryset(self, queryset):
        today = timezone.now().date()
        status_param = self.request.query_params.get("booking_status", "").strip().lower()
        if status_param and status_param != "all":
            if status_param == "upcoming":
                queryset = queryset.filter(
                    booking_status=BookingStatus.CONFIRMED,
                    check_in_date__gte=today,
                )
            elif status_param == "cancelled":
                queryset = queryset.filter(booking_status=BookingStatus.CANCELLED)
            elif status_param == "completed":
                queryset = queryset.filter(booking_status=BookingStatus.COMPLETED)
            elif status_param == "confirmed":
                queryset = queryset.filter(booking_status=BookingStatus.CONFIRMED)
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(booking_reference__icontains=search)
        date_from = self.request.query_params.get("date_from", "").strip()
        if date_from:
            queryset = queryset.filter(check_in_date__gte=date_from)
        date_to = self.request.query_params.get("date_to", "").strip()
        if date_to:
            queryset = queryset.filter(check_out_date__lte=date_to)
        return queryset

    def get_serializer_class(self):
        if self.action == "create":
            return BookingCreateSerializer
        if self.action in ("retrieve", "update", "partial_update"):
            return BookingDetailSerializer
        return BookingListSerializer

    def get_permissions(self):
        if self.action in ("update", "partial_update"):
            return [IsAuthenticated(), IsAdminOrManager()]
        return [IsAuthenticated()]

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        booking = ser.save()
        from apps.emails.tasks import send_booking_confirmation
        from apps.bookings.signals_ws import send_new_booking_notification
        send_booking_confirmation.delay(booking.id)
        send_new_booking_notification(booking)
        return api_response(
            success=True,
            data=BookingDetailSerializer(booking).data,
            message="Booking created. Complete payment to confirm.",
            status_code=status.HTTP_201_CREATED,
        )

    def list(self, request, *args, **kwargs):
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
            data=BookingDetailSerializer(instance).data,
            status_code=200,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", True)
        instance = self.get_object()
        allowed = {"special_requests", "guest_count", "notes"}
        data = {k: v for k, v in request.data.items() if k in allowed}
        if not data:
            return api_response(success=True, data=BookingDetailSerializer(instance).data, status_code=200)
        for attr, value in data.items():
            setattr(instance, attr, value)
        instance.save(update_fields=list(data.keys()) + ["updated_at"])
        return api_response(
            success=True,
            data=BookingDetailSerializer(instance).data,
            message="Booking updated.",
            status_code=200,
        )

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, uuid=None):
        """Cancel booking; apply refund policy and process refund if already paid."""
        booking = self.get_object()
        if booking.booking_status == BookingStatus.CANCELLED:
            return api_response(
                success=False,
                data=None,
                message="Booking is already cancelled.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        refund_info = CancellationSerializer.get_refund_for_booking(booking)
        booking.booking_status = BookingStatus.CANCELLED
        booking.save(update_fields=["booking_status", "updated_at"])
        if booking.payment_status == PaymentStatus.PAID and refund_info["refund_amount"] > 0:
            from apps.payments.models import Payment
            from apps.payments.payment_service import process_refund
            success_payment = Payment.objects.filter(
                booking=booking,
                status="success",
            ).order_by("-created_at").first()
            if success_payment:
                process_refund(str(success_payment.uuid), amount=refund_info["refund_amount"])
                booking.refresh_from_db()
        from apps.emails.tasks import send_booking_cancellation
        send_booking_cancellation.delay(booking.id, float(refund_info["refund_amount"]))
        from apps.bookings.signals_ws import send_booking_status_update, send_room_availability_changed
        send_booking_status_update(booking, booking_status=BookingStatus.CANCELLED)
        if booking.room_id:
            send_room_availability_changed(booking.room.uuid, True, "booking_cancelled")
        return api_response(
            success=True,
            data={
                "booking": BookingDetailSerializer(booking).data,
                "refund": refund_info,
            },
            message="Booking cancelled.",
            status_code=200,
        )

    @action(detail=True, methods=["post"], url_path="payment")
    def payment(self, request, uuid=None):
        """Initiate payment for this booking; returns payment record and optional gateway URL."""
        booking = self.get_object()
        if booking.payment_status == PaymentStatus.PAID:
            return api_response(
                success=False,
                data=None,
                message="Booking is already paid.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if booking.booking_status == BookingStatus.CANCELLED:
            return api_response(
                success=False,
                data=None,
                message="Cannot pay for a cancelled booking.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        from apps.payments.payment_service import create_payment
        from apps.payments.serializers import PaymentSerializer
        callback_url = request.data.get("callback_url") or None
        payment_method = request.data.get("payment_method")
        payment, gateway_url = create_payment(booking, callback_url=callback_url, payment_method=payment_method)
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
    def confirm(self, request, uuid=None):
        """Confirm booking after payment (verify with gateway and update status)."""
        booking = self.get_object()
        if booking.payment_status == PaymentStatus.PAID:
            return api_response(
                success=True,
                data=BookingDetailSerializer(booking).data,
                message="Booking already confirmed.",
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
        payment, success = verify_payment(transaction_id)
        if not success or not payment or payment.booking_id != booking.id:
            return api_response(
                success=False,
                data=None,
                message="Payment verification failed or does not match this booking.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        booking.refresh_from_db()
        from apps.emails.tasks import send_payment_receipt
        send_payment_receipt.delay(booking.id, getattr(payment, "id", None))
        from apps.bookings.signals_ws import send_booking_status_update, send_payment_status_update, send_room_availability_changed
        send_booking_status_update(booking)
        send_payment_status_update(booking)
        if booking.room_id:
            send_room_availability_changed(booking.room.uuid, False, "booking_confirmed")
        return api_response(
            success=True,
            data=BookingDetailSerializer(booking).data,
            message="Booking confirmed.",
            status_code=200,
        )

    @action(detail=True, methods=["get"], url_path="invoice")
    def invoice(self, request, uuid=None):
        """Get invoice data for download (JSON; PDF can be added via reportlab)."""
        booking = self.get_object()
        nights = (booking.check_out_date - booking.check_in_date).days
        invoice_data = {
            "booking_reference": booking.booking_reference,
            "check_in_date": str(booking.check_in_date),
            "check_out_date": str(booking.check_out_date),
            "room_number": booking.room.room_number,
            "guest_count": booking.guest_count,
            "total_price": str(booking.total_price),
            "nights": nights,
            "created_at": str(booking.created_at),
        }
        return api_response(success=True, data=invoice_data, status_code=200)


class BookingHoldViewSet(viewsets.ModelViewSet):
    """Create hold (POST), list own holds, destroy (release) hold. No update."""
    permission_classes = [IsAuthenticated]
    serializer_class = BookingHoldSerializer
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
            data=BookingHoldSerializer(hold).data,
            message="Hold created. Complete booking within 10 minutes.",
            status_code=status.HTTP_201_CREATED,
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_active = False
        instance.save(update_fields=["is_active"])
        return api_response(success=True, data=None, message="Hold released.", status_code=200)


class ReviewViewSet(viewsets.ModelViewSet):
    """List reviews, create review for completed booking. Read-only retrieve."""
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
