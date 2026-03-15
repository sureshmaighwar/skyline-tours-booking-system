"""
Admin dashboard API - stats, bookings, rooms, customers, reports, settings.
All under /api/admin/. Permissions: IsAdminDashboardUser; role change & settings: super_admin only.
"""
import csv
import io
import uuid
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from django.conf import settings
from django.http import HttpResponse
from django.db.models import Sum, Count, Q
from django.core.files.storage import default_storage
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from apps.core.validators import validate_file_upload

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
    CustomerCreateUpdateSerializer,
    EmployeeListSerializer,
    EmployeeCreateUpdateSerializer,
    SettingsSerializer,
    ReportExportSerializer,
)
from . import services
from .filters import AdminBookingFilter, AdminRoomFilter, AdminCustomerFilter, AdminEmployeeFilter
from apps.bookings.serializers import BookingDetailSerializer, CancellationSerializer
from apps.rooms.serializers import RoomListSerializer, RoomDetailSerializer, RoomCreateUpdateSerializer, RoomTypeSerializer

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


# Allowed column ids for bookings export (frontend reportColumns.ts). Order preserved when columns not specified.
BOOKING_EXPORT_ALL_COLUMNS = [
    "booking_reference", "guest_name", "guest_email", "guest_phone", "room_number", "room_type",
    "check_in_date", "check_out_date", "guests_count", "total_amount", "booking_status",
    "payment_status", "created_at",
]


def _booking_row(b, columns):
    """Build a list of values for one booking for the given column ids."""
    room = b.room if hasattr(b, "room") and b.room_id else None
    user = b.user if hasattr(b, "user") and b.user_id else None
    guest_name = (b.guest_name or "") if getattr(b, "guest_name", None) is not None else (
        (f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip() or (user.email if user else ""))
    )
    guest_email = getattr(b, "guest_email", None) or (user.email if user else "")
    guest_phone = getattr(b, "guest_phone", None) or (getattr(user, "phone", None) or "")
    room_type_name = room.room_type.name if room and getattr(room, "room_type", None) else ""
    value_map = {
        "booking_reference": b.booking_reference,
        "guest_name": guest_name,
        "guest_email": guest_email,
        "guest_phone": guest_phone,
        "room_number": room.room_number if room else "",
        "room_type": room_type_name,
        "check_in_date": str(b.check_in_date),
        "check_out_date": str(b.check_out_date),
        "guests_count": b.guest_count,
        "total_amount": str(b.total_price),
        "booking_status": b.booking_status,
        "payment_status": b.payment_status,
        "created_at": b.created_at.isoformat() if b.created_at else "",
    }
    return [value_map.get(col, "") for col in columns]


def _export_bookings_csv(queryset, columns=None):
    if not columns:
        columns = BOOKING_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in BOOKING_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = BOOKING_EXPORT_ALL_COLUMNS
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(columns)
    for b in queryset.select_related("room", "room__room_type", "user"):
        writer.writerow(_booking_row(b, columns))
    resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="bookings_export.csv"'
    return resp


def _export_bookings_excel(queryset, columns=None):
    if not columns:
        columns = BOOKING_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in BOOKING_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = BOOKING_EXPORT_ALL_COLUMNS
    try:
        from openpyxl import Workbook
    except ImportError:
        return _export_bookings_csv(queryset, columns)
    wb = Workbook()
    ws = wb.active
    ws.title = "Bookings"
    ws.append(columns)
    for b in queryset.select_related("room", "room__room_type", "user"):
        ws.append(_booking_row(b, columns))
    buffer = io.BytesIO()
    wb.save(buffer)
    resp = HttpResponse(buffer.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = 'attachment; filename="bookings_export.xlsx"'
    return resp


# --------------- Room Management ---------------


class AdminRoomViewSet(viewsets.ModelViewSet):
    """GET /rooms/, GET /rooms/{id}/, POST /rooms/, PUT/PATCH /rooms/{id}/, DELETE /rooms/{id}/, PUT /rooms/{id}/status/, POST /rooms/bulk-update/, POST /rooms/{id}/maintenance/."""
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
        if self.action in ("create", "update", "partial_update"):
            return RoomCreateUpdateSerializer
        if self.action == "retrieve":
            return RoomDetailSerializer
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
        instance = self.get_object()
        return _api_response(success=True, data=RoomDetailSerializer(instance).data)

    def create(self, request, *args, **kwargs):
        ser = RoomCreateUpdateSerializer(data=request.data)
        if not ser.is_valid():
            return _api_response(
                success=False,
                data=ser.errors,
                message="Validation failed. Check the errors and try again.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        room = ser.save()
        room = Room.objects.select_related("room_type").prefetch_related("amenities").get(pk=room.pk)
        return _api_response(
            success=True,
            data=RoomDetailSerializer(room).data,
            message="Room created.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = RoomCreateUpdateSerializer(instance, data=request.data, partial=partial)
        if not ser.is_valid():
            return _api_response(
                success=False,
                data=ser.errors,
                message="Validation failed. Check the errors and try again.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        room = ser.save()
        room = Room.objects.select_related("room_type").prefetch_related("amenities").get(pk=room.pk)
        return _api_response(success=True, data=RoomDetailSerializer(room).data, message="Room updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return _api_response(success=True, data=None, message="Room deleted.", status_code=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="room-types")
    def room_types(self, request):
        """List room types for admin (same data as GET /api/rooms/types/). Uses admin auth."""
        types_qs = RoomType.objects.all().order_by("id")
        data = RoomTypeSerializer(types_qs, many=True).data
        return _api_response(success=True, data=data, status_code=200)

    @action(detail=False, methods=["post"], url_path="upload-images")
    def upload_images(self, request):
        """Accept multipart files (key 'files' or 'images'). Returns list of absolute URLs."""
        files = request.FILES.getlist("files") or request.FILES.getlist("images")
        if not files:
            return _api_response(
                success=False,
                data=None,
                message="No files provided. Use form field 'files' or 'images'.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        urls = []
        for f in files:
            try:
                validate_file_upload(f)
            except Exception as e:
                return _api_response(
                    success=False,
                    data=None,
                    message=str(e),
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            ext = f.name.rsplit(".", 1)[-1].lower() if "." in f.name else "jpg"
            if ext not in ("jpg", "jpeg", "png", "gif", "webp", "svg"):
                ext = "jpg"
            path = "rooms/{year}/{month}/{uid}.{ext}".format(
                year=timezone.now().strftime("%Y"),
                month=timezone.now().strftime("%m"),
                uid=uuid.uuid4().hex,
                ext=ext,
            )
            saved = default_storage.save(path, f)
            url = request.build_absolute_uri(settings.MEDIA_URL + saved)
            urls.append(url)
        return _api_response(success=True, data={"urls": urls}, message="Uploaded.")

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


class AdminCustomerViewSet(viewsets.ModelViewSet):
    """GET/POST /customers/, GET/PUT/PATCH/DELETE /customers/{id}/, PUT /customers/{id}/role/, POST/DELETE /customers/{id}/block/."""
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
        if self.action in ("create", "update", "partial_update"):
            return CustomerCreateUpdateSerializer
        return CustomerListSerializer

    def create(self, request, *args, **kwargs):
        ser = CustomerCreateUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        password = data.get("password") or User.objects.make_random_password(length=12)
        user = User.objects.create_user(
            username=data["email"],
            email=data["email"],
            password=password,
            first_name=data.get("first_name") or "",
            last_name=data.get("last_name") or "",
            phone=data.get("phone") or "",
            role=UserRole.CUSTOMER,
        )
        out = {"id": str(user.uuid), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or ""}
        return _api_response(success=True, data=out, message="Customer created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        user = self.get_object()
        ser = CustomerCreateUpdateSerializer(data=request.data, partial=kwargs.get("partial", True))
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        if "email" in data:
            user.email = data["email"]
            user.username = data["email"]
        if "first_name" in data:
            user.first_name = data["first_name"]
        if "last_name" in data:
            user.last_name = data["last_name"]
        if "phone" in data:
            user.phone = data["phone"]
        if data.get("password"):
            user.set_password(data["password"])
        update_fields = ["email", "username", "first_name", "last_name", "phone", "updated_at"]
        if data.get("password"):
            update_fields.append("password")
        user.save(update_fields=update_fields)
        out = {"id": str(user.uuid), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or ""}
        return _api_response(success=True, data=out, message="Customer updated.")

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        user.delete()
        return _api_response(success=True, message="Customer deleted.", status_code=status.HTTP_200_OK)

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

    @action(detail=True, methods=["post", "delete"], url_path="block")
    def block_toggle(self, request, id=None):
        user = self.get_object()
        if request.method == "DELETE":
            user.is_active = True
            user.save(update_fields=["is_active", "updated_at"])
            message = "Account unblocked."
        else:
            user.is_active = False
            user.save(update_fields=["is_active", "updated_at"])
            message = "Account blocked."
        data = {"id": str(user.uuid), "email": user.email, "role": user.role, "is_active": user.is_active}
        return _api_response(success=True, data=data, message=message)

    @action(detail=False, methods=["get"], url_path="role-counts")
    def role_counts(self, request):
        """GET /customers/role-counts/ - counts per role for Roles tab."""
        qs = User.objects.values("role").annotate(count=Count("id"))
        out = {c["role"]: c["count"] for c in qs}
        for r in [UserRole.CUSTOMER, UserRole.RECEPTIONIST, UserRole.MANAGER, UserRole.MAINTENANCE, UserRole.SUPER_ADMIN]:
            out.setdefault(r, 0)
        return _api_response(success=True, data=out)


# --------------- Admin Employees (staff) ---------------

STAFF_ROLES = [UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.RECEPTIONIST, UserRole.MAINTENANCE]


class AdminEmployeeViewSet(viewsets.ModelViewSet):
    """GET/POST /employees/, GET/PUT/PATCH/DELETE /employees/{id}/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "uuid"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminEmployeeFilter
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    ordering_fields = ["date_joined", "email", "role"]
    ordering = ["-date_joined"]

    def get_queryset(self):
        return User.objects.filter(role__in=STAFF_ROLES).order_by("-date_joined")

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return EmployeeCreateUpdateSerializer
        return EmployeeListSerializer

    def create(self, request, *args, **kwargs):
        ser = EmployeeCreateUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        password = data.get("password") or User.objects.make_random_password(length=12)
        user = User.objects.create_user(
            username=data["email"],
            email=data["email"],
            password=password,
            first_name=data.get("first_name") or "",
            last_name=data.get("last_name") or "",
            phone=data.get("phone") or "",
            role=data["role"],
        )
        out = {"id": str(user.uuid), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or "", "role": user.role}
        return _api_response(success=True, data=out, message="Employee created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        user = self.get_object()
        ser = EmployeeCreateUpdateSerializer(data=request.data, partial=kwargs.get("partial", True))
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        if "email" in data:
            user.email = data["email"]
            user.username = data["email"]
        if "first_name" in data:
            user.first_name = data["first_name"]
        if "last_name" in data:
            user.last_name = data["last_name"]
        if "phone" in data:
            user.phone = data["phone"]
        if "role" in data:
            user.role = data["role"]
        if data.get("password"):
            user.set_password(data["password"])
        update_fields = ["email", "username", "first_name", "last_name", "phone", "role", "updated_at"]
        if data.get("password"):
            update_fields.append("password")
        user.save(update_fields=update_fields)
        out = {"id": str(user.uuid), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or "", "role": user.role}
        return _api_response(success=True, data=out, message="Employee updated.")

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        user.delete()
        return _api_response(success=True, message="Employee removed.", status_code=status.HTTP_200_OK)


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
        columns = ser.validated_data.get("columns") or []
        if report_type == "bookings":
            qs = Booking.objects.filter(created_at__date__gte=start, created_at__date__lte=end).select_related("room", "room__room_type", "user")[:10000]
            if fmt == "csv":
                return _export_bookings_csv(qs, columns=columns if columns else None)
            if fmt == "excel":
                return _export_bookings_excel(qs, columns=columns if columns else None)
            if fmt == "pdf":
                return _export_bookings_pdf(qs, columns=columns if columns else None)
        return _api_response(success=False, data=None, message="Unsupported format or report type.", status_code=status.HTTP_400_BAD_REQUEST)


def _export_bookings_pdf(queryset, columns=None):
    if not columns:
        columns = BOOKING_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in BOOKING_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = BOOKING_EXPORT_ALL_COLUMNS
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    except ImportError:
        return HttpResponse("PDF export requires reportlab.", status=501)
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    data = [list(columns)]
    for b in queryset.select_related("room", "room__room_type", "user"):
        data.append(_booking_row(b, columns))
    t = Table(data)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.grey), ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke)]))
    doc.build([t])
    resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="bookings_report.pdf"'
    return resp


# --------------- System Health (Monitoring) ---------------

SYSTEM_HEALTH_CACHE_PREFIX = "admin_system_health:"
SYSTEM_HEALTH_LOGS_KEY = SYSTEM_HEALTH_CACHE_PREFIX + "logs"
SYSTEM_HEALTH_ALERTS_KEY = SYSTEM_HEALTH_CACHE_PREFIX + "alerts"
SYSTEM_HEALTH_LAST_CHECK_KEY = SYSTEM_HEALTH_CACHE_PREFIX + "last_check"
MAX_LOGS = 500
MAX_ALERTS = 100


def _get_system_health_status(request):
    """Build system status dict (database, api, redis, door_locks, email, payment)."""
    from django.core.cache import cache
    from django.db import connection

    now = timezone.now()
    db_online = False
    db_latency_ms = None
    try:
        start = timezone.now()
        connection.ensure_connection()
        db_online = True
        db_latency_ms = round((timezone.now() - start).total_seconds() * 1000)
    except Exception:
        pass

    cache_online = False
    cache_info = {}
    try:
        cache.set(SYSTEM_HEALTH_LAST_CHECK_KEY, now.isoformat(), 60)
        cache_online = True
        cache_info = {"memory_used_mb": None, "connected_clients": None}
    except Exception:
        pass

    email_configured = bool(getattr(settings, "EMAIL_HOST", None))
    payment_configured = bool(getattr(settings, "STRIPE_SECRET_KEY", None) or getattr(settings, "PAYMENT_GATEWAY_URL", None))

    return {
        "database": {
            "online": db_online,
            "latency_ms": db_latency_ms,
            "last_backup": None,
            "storage_used_mb": None,
        },
        "api": {
            "online": True,
            "response_time_avg_ms": db_latency_ms or 0,
            "requests_per_minute": None,
            "error_rate_percent": 0,
        },
        "redis": {
            "online": cache_online,
            "memory_used_mb": cache_info.get("memory_used_mb"),
            "connected_clients": cache_info.get("connected_clients"),
        },
        "door_locks": {
            "total": 0,
            "online": 0,
            "offline": 0,
            "battery_alerts": 0,
        },
        "email_service": {
            "configured": email_configured,
            "last_sent_at": None,
            "failed_24h": 0,
        },
        "payment_gateway": {
            "configured": payment_configured,
            "last_transaction_at": None,
            "failed_24h": 0,
        },
        "last_check_at": now.isoformat(),
    }


def _get_logs_from_cache():
    from django.core.cache import cache
    logs = cache.get(SYSTEM_HEALTH_LOGS_KEY)
    if not logs:
        import logging
        # Seed with a few placeholder entries
        logs = [
            {"id": "1", "timestamp": timezone.now().isoformat(), "severity": "info", "module": "auth", "message": "System health check initialized.", "stack_trace": None, "user_id": None, "action_taken": None},
        ]
        cache.set(SYSTEM_HEALTH_LOGS_KEY, logs, 86400 * 2)
    return logs


def _get_alerts_from_cache():
    from django.core.cache import cache
    alerts = cache.get(SYSTEM_HEALTH_ALERTS_KEY)
    if not alerts:
        alerts = [
            {"id": "1", "title": "System health check active", "severity": "info", "timestamp": timezone.now().isoformat()},
        ]
        cache.set(SYSTEM_HEALTH_ALERTS_KEY, alerts, 86400)
    return alerts


class AdminSystemHealthViewSet(viewsets.ViewSet):
    """GET /system-health/, /system-health/logs/, /system-health/metrics/, /system-health/alerts/; POST acknowledge, resolve."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]

    def list(self, request):
        data = _get_system_health_status(request)
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="logs")
    def logs(self, request):
        from django.core.cache import cache
        severity = request.query_params.get("severity")
        module = request.query_params.get("module")
        search = (request.query_params.get("search") or "").strip().lower()
        page = max(1, int(request.query_params.get("page", 1)))
        page_size = min(100, max(1, int(request.query_params.get("page_size", 20))))
        logs = _get_logs_from_cache()
        if severity:
            logs = [l for l in logs if (l.get("severity") or "").lower() == severity.lower()]
        if module:
            logs = [l for l in logs if (l.get("module") or "").lower() == module.lower()]
        if search:
            logs = [l for l in logs if search in (l.get("message") or "").lower() or search in (l.get("module") or "").lower()]
        total = len(logs)
        start = (page - 1) * page_size
        results = logs[start:start + page_size]
        return _api_response(success=True, data={
            "results": results,
            "count": total,
            "page": page,
            "page_size": page_size,
            "next": start + page_size < total,
            "previous": page > 1,
        })

    @action(detail=False, methods=["get"], url_path="metrics")
    def metrics(self, request):
        now = timezone.now()
        # Placeholder time series (last 24h buckets, 7d for error rate)
        response_times = [{"time": (now - timedelta(hours=i)).isoformat(), "value_ms": 20 + (i % 30)} for i in range(24, 0, -1)]
        requests_per_min = [{"time": (now - timedelta(hours=i)).isoformat(), "value": 10 + (i % 50)} for i in range(24, 0, -1)]
        error_rates = [{"date": (now - timedelta(days=i)).strftime("%Y-%m-%d"), "value_percent": 0.1 + (i % 3) * 0.1} for i in range(6, -1, -1)]
        return _api_response(success=True, data={
            "response_time_24h": response_times,
            "requests_per_minute_24h": requests_per_min,
            "error_rate_7d": error_rates,
            "database_avg_query_ms": 5,
            "cache_hit_rate_percent": 85,
        })

    @action(detail=False, methods=["get"], url_path="alerts")
    def alerts_list(self, request):
        alerts = _get_alerts_from_cache()
        return _api_response(success=True, data={"results": alerts, "count": len(alerts)})

    @action(detail=False, methods=["post"], url_path="alerts/acknowledge")
    def acknowledge_alert(self, request):
        from django.core.cache import cache
        alert_id = (request.data or {}).get("alert_id") or (request.data or {}).get("id")
        if not alert_id:
            return _api_response(success=False, data=None, message="alert_id required.", status_code=status.HTTP_400_BAD_REQUEST)
        alerts = _get_alerts_from_cache()
        for a in alerts:
            if str(a.get("id")) == str(alert_id):
                a["acknowledged"] = True
                a["acknowledged_at"] = timezone.now().isoformat()
                a["acknowledged_by"] = str(getattr(request.user, "uuid", request.user.id))
                cache.set(SYSTEM_HEALTH_ALERTS_KEY, alerts, 86400)
                return _api_response(success=True, data=a)
        return _api_response(success=False, data=None, message="Alert not found.", status_code=status.HTTP_404_NOT_FOUND)

    @action(detail=False, methods=["post"], url_path="alerts/resolve")
    def resolve_alert(self, request):
        from django.core.cache import cache
        alert_id = (request.data or {}).get("alert_id") or (request.data or {}).get("id")
        if not alert_id:
            return _api_response(success=False, data=None, message="alert_id required.", status_code=status.HTTP_400_BAD_REQUEST)
        alerts = _get_alerts_from_cache()
        new_alerts = [a for a in alerts if str(a.get("id")) != str(alert_id)]
        if len(new_alerts) == len(alerts):
            return _api_response(success=False, data=None, message="Alert not found.", status_code=status.HTTP_404_NOT_FOUND)
        cache.set(SYSTEM_HEALTH_ALERTS_KEY, new_alerts, 86400)
        return _api_response(success=True, data={"resolved": True})

    @action(detail=False, methods=["get"], url_path="logs/export")
    def export_logs(self, request):
        import csv
        logs = _get_logs_from_cache()
        severity = request.query_params.get("severity")
        if severity:
            logs = [l for l in logs if (l.get("severity") or "").lower() == severity.lower()]
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["id", "timestamp", "severity", "module", "message", "user_id", "action_taken"])
        for l in logs[:1000]:
            writer.writerow([
                l.get("id"), l.get("timestamp"), l.get("severity"), l.get("module"),
                l.get("message"), l.get("user_id"), l.get("action_taken"),
            ])
        resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="system_health_logs.csv"'
        return resp

    @action(detail=False, methods=["post"], url_path="logs/clear")
    def clear_logs(self, request):
        from django.core.cache import cache
        cache.set(SYSTEM_HEALTH_LOGS_KEY, [], 86400)
        return _api_response(success=True, data={"cleared": True})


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
        data = {
            "property_name": cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "property_name") or "",
            "address": cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "address") or "",
            "contact_info": cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "contact_info") or "",
            "cancellation_policy": cancellation,
            "email_templates": email_templates,
            "payment_notes": cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "payment_notes") or "",
            "security_notes": cache.get(ADMIN_SETTINGS_CACHE_PREFIX + "security_notes") or "",
        }
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["put", "patch"], url_path="update")
    def update_settings(self, request):
        from django.core.cache import cache
        ser = SettingsSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        for key in ("property_name", "address", "contact_info", "payment_notes", "security_notes"):
            if key in ser.validated_data:
                cache.set(ADMIN_SETTINGS_CACHE_PREFIX + key, ser.validated_data[key] or "", ADMIN_SETTINGS_TTL)
        if "cancellation_policy" in ser.validated_data:
            cache.set(ADMIN_SETTINGS_CACHE_PREFIX + "cancellation_policy", ser.validated_data["cancellation_policy"], ADMIN_SETTINGS_TTL)
        if "email_templates" in ser.validated_data:
            cache.set(ADMIN_SETTINGS_CACHE_PREFIX + "email_templates", ser.validated_data["email_templates"], ADMIN_SETTINGS_TTL)
        return self.list(request)
