"""
Admin dashboard API - stats, bookings, rooms, customers, reports, settings.
All under /api/admin/. Permissions: IsAdminDashboardUser; role change & settings: super_admin only.
"""
import csv
import io
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from django.http import HttpResponse
from django.db.models import Sum, Count, Q
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from apps.rooms.models import Room, RoomType, RoomStatus
from apps.bookings.models import Booking, BookingStatus, PaymentStatus
from apps.accounts.models import User
from apps.accounts.models import UserRole
from apps.maintenance.models import MaintenanceSchedule, MaintenanceType, MaintenanceStatus
from apps.payments.models import Payment
from apps.payments.payment_service import process_refund

from .permissions import IsAdminDashboardUser, IsSuperAdmin
from .serializers import (
    DashboardStatsSerializer,
    BookingTrendResponseSerializer,
    RevenueTrendResponseSerializer,
    OccupancyReportSerializer,
    TodayStatsSerializer,
    BookingStatusUpdateSerializer,
    RoomStatusUpdateSerializer,
    BulkRoomUpdateSerializer,
    ScheduleMaintenanceSerializer,
    CustomerRoleUpdateSerializer,
    SettingsSerializer,
    ReportExportSerializer,
)
from . import services
from .filters import AdminBookingFilter, AdminRoomFilter, AdminCustomerFilter
from apps.bookings.serializers import BookingDetailSerializer, CancellationSerializer
from apps.rooms.serializers import RoomListSerializer

# Cache keys for settings (no model)
ADMIN_SETTINGS_CACHE_PREFIX = "admin_settings:"
ADMIN_SETTINGS_TTL = 86400 * 7  # 7 days


def _api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


class AdminPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


# --------------- Dashboard Stats ---------------


class AdminDashboardViewSet(viewsets.ViewSet):
    """GET /stats/, /stats/bookings-trend/, /stats/revenue-trend/, /stats/occupancy-rate/, /stats/today/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]

    def list(self, request):
        """GET /stats/ - main dashboard stats."""
        data = services.get_dashboard_stats(use_cache=True)
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="bookings-trend")
    def bookings_trend(self, request):
        data = services.get_bookings_trend(use_cache=True)
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="revenue-trend")
    def revenue_trend(self, request):
        data = services.get_revenue_trend(use_cache=True)
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="occupancy-rate")
    def occupancy_rate(self, request):
        data = services.get_occupancy_by_room_type(use_cache=True)
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="today")
    def today(self, request):
        data = services.get_today_stats(use_cache=True)
        return _api_response(success=True, data=data)


# --------------- Booking Management ---------------


class AdminBookingViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /bookings/, GET /bookings/{id}/, PUT /bookings/{id}/status/, POST /bookings/{id}/refund/, GET /bookings/export/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "uuid"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminBookingFilter
    search_fields = ["booking_reference", "guest_name", "guest_email", "user__email"]
    ordering_fields = ["created_at", "check_in_date", "total_price"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return Booking.objects.select_related("room", "room__room_type", "user").order_by("-created_at")

    def get_serializer_class(self):
        return BookingDetailSerializer

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            ser = self.get_serializer(page, many=True)
            data = self.get_paginated_response(ser.data).data
            return _api_response(success=True, data=data)
        ser = self.get_serializer(queryset, many=True)
        return _api_response(success=True, data=ser.data)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        return _api_response(success=True, data=BookingDetailSerializer(instance).data)

    @action(detail=True, methods=["put"], url_path="status")
    def update_status(self, request, id=None):
        booking = self.get_object()
        ser = BookingStatusUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        booking.booking_status = ser.validated_data["booking_status"]
        booking.save(update_fields=["booking_status", "updated_at"])
        return _api_response(
            success=True,
            data=BookingDetailSerializer(booking).data,
            message="Status updated.",
        )

    @action(detail=True, methods=["post"], url_path="refund")
    def refund(self, request, id=None):
        booking = self.get_object()
        if booking.booking_status == BookingStatus.CANCELLED:
            return _api_response(success=False, data=None, message="Booking is already cancelled.", status_code=status.HTTP_400_BAD_REQUEST)
        refund_info = CancellationSerializer.get_refund_for_booking(booking)
        payment = Payment.objects.filter(booking=booking, status="success").order_by("-created_at").first()
        if not payment:
            return _api_response(success=False, data=None, message="No successful payment found.", status_code=status.HTTP_400_BAD_REQUEST)
        ok, msg = process_refund(str(payment.uuid), amount=refund_info["refund_amount"])
        if not ok:
            return _api_response(success=False, data=None, message=msg or "Refund failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
        booking.booking_status = BookingStatus.CANCELLED
        booking.payment_status = PaymentStatus.REFUNDED
        booking.save(update_fields=["booking_status", "payment_status", "updated_at"])
        return _api_response(
            success=True,
            data={"booking": BookingDetailSerializer(booking).data, "refund": refund_info},
            message="Refund processed.",
        )

    @action(detail=False, methods=["get"], url_path="export")
    def export(self, request):
        fmt = request.query_params.get("format", "csv").lower()
        if fmt not in ("csv", "excel"):
            fmt = "csv"
        queryset = self.filter_queryset(self.get_queryset())[:10000]
        if fmt == "csv":
            return _export_bookings_csv(queryset)
        return _export_bookings_excel(queryset)


def _export_bookings_csv(queryset):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([
        "booking_reference", "room_number", "check_in", "check_out", "total_price",
        "booking_status", "payment_status", "guest_count", "user_email", "created_at",
    ])
    for b in queryset.select_related("room", "user"):
        writer.writerow([
            b.booking_reference,
            b.room.room_number if b.room_id else "",
            str(b.check_in_date),
            str(b.check_out_date),
            str(b.total_price),
            b.booking_status,
            b.payment_status,
            b.guest_count,
            b.user.email if b.user_id else (b.guest_email or ""),
            b.created_at.isoformat() if b.created_at else "",
        ])
    resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="bookings_export.csv"'
    return resp


def _export_bookings_excel(queryset):
    try:
        from openpyxl import Workbook
        from openpyxl.writer.excel import save_virtual_workbook
    except ImportError:
        return _export_bookings_csv(queryset)
    wb = Workbook()
    ws = wb.active
    ws.title = "Bookings"
    headers = [
        "booking_reference", "room_number", "check_in", "check_out", "total_price",
        "booking_status", "payment_status", "guest_count", "user_email", "created_at",
    ]
    ws.append(headers)
    for b in queryset.select_related("room", "user"):
        ws.append([
            b.booking_reference,
            b.room.room_number if b.room_id else "",
            str(b.check_in_date),
            str(b.check_out_date),
            float(b.total_price),
            b.booking_status,
            b.payment_status,
            b.guest_count,
            b.user.email if b.user_id else (b.guest_email or ""),
            b.created_at.isoformat() if b.created_at else "",
        ])
    buffer = io.BytesIO()
    wb.save(buffer)
    resp = HttpResponse(buffer.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = 'attachment; filename="bookings_export.xlsx"'
    return resp


# --------------- Room Management ---------------


class AdminRoomViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /rooms/, GET /rooms/{id}/, PUT /rooms/{id}/status/, POST /rooms/bulk-update/, POST /rooms/{id}/maintenance/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "uuid"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminRoomFilter
    search_fields = ["room_number", "description"]
    ordering_fields = ["room_number", "floor_number", "price_per_night"]
    ordering = ["floor_number", "room_number"]

    def get_queryset(self):
        return Room.objects.select_related("room_type").prefetch_related("amenities").all()

    def get_serializer_class(self):
        return RoomListSerializer

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            ser = self.get_serializer(page, many=True)
            data = self.get_paginated_response(ser.data).data
            return _api_response(success=True, data=data)
        ser = self.get_serializer(queryset, many=True)
        return _api_response(success=True, data=ser.data)

    def retrieve(self, request, *args, **kwargs):
        from apps.rooms.serializers import RoomDetailSerializer
        instance = self.get_object()
        return _api_response(success=True, data=RoomDetailSerializer(instance).data)

    @action(detail=True, methods=["put"], url_path="status")
    def update_status(self, request, id=None):
        room = self.get_object()
        ser = RoomStatusUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        room.status = ser.validated_data["status"]
        room.save(update_fields=["status", "updated_at"])
        from apps.bookings.signals_ws import send_room_availability_changed
        send_room_availability_changed(room.uuid, room.status == RoomStatus.AVAILABLE, "admin_status_update")
        from apps.rooms.serializers import RoomDetailSerializer
        return _api_response(
            success=True,
            data=RoomDetailSerializer(room).data,
            message="Status updated.",
        )

    @action(detail=False, methods=["post"], url_path="bulk-update")
    def bulk_update(self, request):
        ser = BulkRoomUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        room_ids = ser.validated_data["room_ids"]
        action_name = ser.validated_data["action"]
        status_map = {"set_available": RoomStatus.AVAILABLE, "set_maintenance": RoomStatus.MAINTENANCE, "set_booked": RoomStatus.BOOKED}
        new_status = status_map.get(action_name, RoomStatus.AVAILABLE)
        updated = Room.objects.filter(uuid__in=room_ids).update(status=new_status)
        from apps.bookings.signals_ws import send_room_availability_changed
        for rid in room_ids:
            send_room_availability_changed(rid, new_status == RoomStatus.AVAILABLE, "admin_bulk_update")
        return _api_response(success=True, data={"updated_count": updated}, message=f"Updated {updated} rooms.")

    @action(detail=True, methods=["post"], url_path="maintenance")
    def schedule_maintenance(self, request, id=None):
        room = self.get_object()
        ser = ScheduleMaintenanceSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        MaintenanceSchedule.objects.create(
            room=room,
            scheduled_by=request.user,
            start_datetime=ser.validated_data["start_datetime"],
            end_datetime=ser.validated_data["end_datetime"],
            maintenance_type=ser.validated_data["maintenance_type"],
            notes=ser.validated_data.get("notes", ""),
        )
        return _api_response(success=True, data=None, message="Maintenance scheduled.", status_code=status.HTTP_201_CREATED)


# --------------- Customer Management ---------------


class AdminCustomerViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /customers/, GET /customers/{id}/, PUT /customers/{id}/role/, POST /customers/{id}/block/, DELETE /customers/{id}/block/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "uuid"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminCustomerFilter
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    ordering_fields = ["date_joined", "email"]
    ordering = ["-date_joined"]

    def get_queryset(self):
        return User.objects.filter(role=UserRole.CUSTOMER).order_by("-date_joined")

    def get_serializer_class(self):
        from .serializers import CustomerListSerializer
        return CustomerListSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        booking_qs = Booking.objects.filter(user=instance).select_related("room", "room__room_type").order_by("-created_at")
        booking_count = booking_qs.count()
        bookings = booking_qs[:50]
        data = {
            "id": str(instance.uuid),
            "email": instance.email,
            "username": instance.username,
            "first_name": instance.first_name,
            "last_name": instance.last_name,
            "phone": instance.phone or "",
            "role": instance.role,
            "is_active": instance.is_active,
            "is_verified": getattr(instance, "is_verified", False),
            "date_joined": instance.date_joined,
            "booking_count": booking_count,
            "booking_history": [BookingDetailSerializer(b).data for b in bookings],
        }
        return _api_response(success=True, data=data)

    @action(detail=True, methods=["put"], url_path="role", permission_classes=[IsAuthenticated, IsSuperAdmin])
    def update_role(self, request, id=None):
        user = self.get_object()
        ser = CustomerRoleUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user.role = ser.validated_data["role"]
        user.save(update_fields=["role", "updated_at"])
        from .serializers import CustomerDetailSerializer
        data = {"id": str(user.uuid), "email": user.email, "username": user.username, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or "", "role": user.role, "is_active": user.is_active, "is_verified": getattr(user, "is_verified", False), "date_joined": user.date_joined}
        return _api_response(success=True, data=data, message="Role updated.")

    @action(detail=True, methods=["post"], url_path="block")
    def block(self, request, id=None):
        user = self.get_object()
        user.is_active = False
        user.save(update_fields=["is_active", "updated_at"])
        data = {"id": str(user.uuid), "email": user.email, "role": user.role, "is_active": user.is_active}
        return _api_response(success=True, data=data, message="Account blocked.")

    @action(detail=True, methods=["delete"], url_path="block")
    def unblock(self, request, id=None):
        user = self.get_object()
        user.is_active = True
        user.save(update_fields=["is_active", "updated_at"])
        data = {"id": str(user.uuid), "email": user.email, "role": user.role, "is_active": user.is_active}
        return _api_response(success=True, data=data, message="Account unblocked.")


# --------------- Reports ---------------


class AdminReportViewSet(viewsets.ViewSet):
    """GET /reports/revenue/, /reports/occupancy/, /reports/customers/, POST /reports/export/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]

    @action(detail=False, methods=["get"], url_path="revenue")
    def revenue(self, request):
        today = timezone.now().date()
        start = request.query_params.get("start_date") or (today - timedelta(days=365))
        end = request.query_params.get("end_date") or today
        if isinstance(start, str):
            from datetime import datetime
            start = datetime.strptime(start, "%Y-%m-%d").date()
        if isinstance(end, str):
            from datetime import datetime
            end = datetime.strptime(end, "%Y-%m-%d").date()
        room_type_id = request.query_params.get("room_type_id")
        qs = Booking.objects.filter(
            payment_status=PaymentStatus.PAID,
            check_in_date__gte=start,
            check_in_date__lte=end,
        )
        if room_type_id:
            qs = qs.filter(room__room_type_id=room_type_id)
        total_revenue = qs.aggregate(total=Sum("total_price"))["total"] or Decimal("0.00")
        booking_count = qs.count()
        from django.db.models.functions import TruncMonth
        by_month_qs = qs.annotate(month=TruncMonth("check_in_date")).values("month").annotate(
            revenue=Sum("total_price"),
            count=Count("id"),
        ).order_by("month")
        by_month = [{"month": str(m["month"]), "revenue": m["revenue"], "count": m["count"]} for m in by_month_qs]
        data = {"start_date": str(start), "end_date": str(end), "total_revenue": total_revenue, "booking_count": booking_count, "by_month": by_month}
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="occupancy")
    def occupancy(self, request):
        today = timezone.now().date()
        start = request.query_params.get("start_date") or (today - timedelta(days=30))
        end = request.query_params.get("end_date") or today
        if isinstance(start, str):
            from datetime import datetime
            start = datetime.strptime(start, "%Y-%m-%d").date()
        if isinstance(end, str):
            from datetime import datetime
            end = datetime.strptime(end, "%Y-%m-%d").date()
        days = (end - start).days or 1
        total_rooms = Room.objects.count()
        room_nights_avail = total_rooms * days
        booked = Booking.objects.exclude(booking_status=BookingStatus.CANCELLED).filter(
            check_in_date__lt=end + timedelta(days=1),
            check_out_date__gt=start,
        )
        rn = 0
        for b in booked.only("check_in_date", "check_out_date"):
            in_s = max(b.check_in_date, start)
            out_e = min(b.check_out_date, end + timedelta(days=1))
            if out_e > in_s:
                rn += (out_e - in_s).days
        overall_rate = round((rn / room_nights_avail) * 100, 2) if room_nights_avail else 0.0
        by_room_type = []
        for rt in RoomType.objects.all():
            rooms = Room.objects.filter(room_type=rt)
            cnt = rooms.count()
            if cnt == 0:
                continue
            rn_rt = cnt * days
            b_rt = booked.filter(room__room_type=rt)
            rn_b = 0
            for b in b_rt.only("check_in_date", "check_out_date"):
                in_s = max(b.check_in_date, start)
                out_e = min(b.check_out_date, end + timedelta(days=1))
                if out_e > in_s:
                    rn_b += (out_e - in_s).days
            by_room_type.append({
                "room_type_id": rt.id,
                "room_type_code": rt.code,
                "room_type_name": rt.name,
                "total_rooms": cnt,
                "room_nights_booked": rn_b,
                "occupancy_rate": round((rn_b / rn_rt) * 100, 2) if rn_rt else 0.0,
            })
        data = {"start_date": str(start), "end_date": str(end), "overall_occupancy_rate": overall_rate, "by_room_type": by_room_type}
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="customers")
    def customers_report(self, request):
        from datetime import timedelta
        today = timezone.now().date()
        last30 = today - timedelta(days=30)
        # Users who made their first booking in last 30 days = new
        from django.db.models import Min
        first_booking_dates = Booking.objects.exclude(booking_status=BookingStatus.CANCELLED).exclude(user_id__isnull=True).values("user_id").annotate(first_created=Min("created_at"))
        new_ids = {x["user_id"] for x in first_booking_dates if x["first_created"] and x["first_created"].date() >= last30}
        all_customer_ids = set(Booking.objects.exclude(booking_status=BookingStatus.CANCELLED).exclude(user_id__isnull=True).values_list("user_id", flat=True).distinct())
        returning_ids = all_customer_ids - new_ids
        top = User.objects.filter(bookings__booking_status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED]).annotate(
            booking_count=Count("bookings"),
            total_spent=Sum("bookings__total_price"),
        ).order_by("-total_spent")[:20]
        top_list = [
            {"user_id": str(u.uuid), "email": u.email or "", "booking_count": getattr(u, "booking_count", 0), "total_spent": str(getattr(u, "total_spent", 0) or 0)}
            for u in top
        ]
        data = {
            "new_customers_count": len(new_ids),
            "returning_customers_count": len(returning_ids),
            "top_customers": top_list,
        }
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["post"], url_path="export")
    def export_report(self, request):
        ser = ReportExportSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        fmt = ser.validated_data["format"]
        report_type = ser.validated_data["report_type"]
        start = ser.validated_data.get("start_date") or (timezone.now().date() - timedelta(days=30))
        end = ser.validated_data.get("end_date") or timezone.now().date()
        if report_type == "bookings":
            qs = Booking.objects.filter(created_at__date__gte=start, created_at__date__lte=end).select_related("room", "user")[:10000]
            if fmt == "csv":
                return _export_bookings_csv(qs)
            if fmt == "excel":
                return _export_bookings_excel(qs)
            if fmt == "pdf":
                return _export_bookings_pdf(qs)
        return _api_response(success=False, data=None, message="Unsupported format or report type.", status_code=status.HTTP_400_BAD_REQUEST)


def _export_bookings_pdf(queryset):
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    except ImportError:
        return HttpResponse("PDF export requires reportlab.", status=501)
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    data = [["Reference", "Room", "Check-in", "Check-out", "Total", "Status"]]
    for b in queryset.select_related("room", "user"):
        data.append([b.booking_reference, b.room.room_number if b.room_id else "", str(b.check_in_date), str(b.check_out_date), str(b.total_price), b.booking_status])
    t = Table(data)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.grey), ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke)]))
    doc.build([t])
    resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="bookings_report.pdf"'
    return resp


# --------------- Settings ---------------


class AdminSettingsViewSet(viewsets.ViewSet):
    """GET /settings/, PUT /settings/ (super_admin only for PUT)."""
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.action == "update_settings":
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

    def list(self, request):
        from django.core.cache import cache
        cancellation = cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "cancellation_policy") or {
            "full_refund_days": 7,
            "partial_50_days": 3,
            "partial_25_days": 1,
        }
        email_templates = cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "email_templates") or {
            "booking_confirmation_subject": "Booking Confirmation - {{reference}}",
            "payment_receipt_subject": "Payment Receipt - {{reference}}",
        }
        return _api_response(success=True, data={"cancellation_policy": cancellation, "email_templates": email_templates})

    @action(detail=False, methods=["put"], url_path="")
    def update_settings(self, request):
        from django.core.cache import cache
        ser = SettingsSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        if "cancellation_policy" in ser.validated_data:
            cache.set(ADMIN_SETTINGS_CACHE_PREFIX + "cancellation_policy", ser.validated_data["cancellation_policy"], ADMIN_SETTINGS_TTL)
        if "email_templates" in ser.validated_data:
            cache.set(ADMIN_SETTINGS_CACHE_PREFIX + "email_templates", ser.validated_data["email_templates"], ADMIN_SETTINGS_TTL)
        return self.list(request)
