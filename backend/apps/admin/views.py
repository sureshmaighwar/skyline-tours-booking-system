"""
Admin dashboard API - stats, bookings, rooms, customers, reports, settings.
All under /api/admin/. Permissions: IsAdminDashboardUser; role change & settings: super_admin only.
"""
import csv
import io
import json
import logging
import uuid
from pathlib import Path
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from django.utils.crypto import get_random_string
from django.conf import settings
from django.http import HttpResponse
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.db import utils as db_utils
from django.db.models import Sum, Count, Q, F, Max, Exists, OuterRef
from django.core.cache import cache
from django.core.files.storage import default_storage
from rest_framework import mixins, serializers, viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from apps.core.validators import validate_file_upload
from apps.core.throttling import SystemHealthUserThrottle

from apps.rooms.models import Amenity, Building, Floor, Room, RoomType, RoomStatus
from apps.bookings.booking_xls_import import parse_booking_spreadsheet_upload
from apps.bookings.models import Booking, OTA_SOURCE_BOOKING_COM, OtaRoomMapping, Reservation, RoomPlatform, Platform
from apps.bookings.ota_booking_com import (
    build_ota_bulk_import_context,
    get_or_create_booking_platform,
    upsert_reservation_from_record,
)
from apps.accounts.models import (
    DISPLAY_TO_ROLE_SLUG,
    ROLE_SLUG_TO_DISPLAY,
    AuthProvider,
    User,
    UserRole,
    UserType,
)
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
    BulkRoomDeleteSerializer,
    RoomImportOptionsSerializer,
    RoomTypeAdminSerializer,
    AmenityAdminSerializer,
    BuildingAdminSerializer,
    FloorAdminSerializer,
    AdminRoomPlatformSerializer,
    AdminRoomDetailSerializer,
    AdminRoomListSerializer,
    ScheduleMaintenanceSerializer,
    CustomerRoleUpdateSerializer,
    CustomerCreateUpdateSerializer,
    EmployeeListSerializer,
    EmployeeCreateUpdateSerializer,
    SettingsSerializer,
    ReportExportSerializer,
    ProductAnnouncementBroadcastSerializer,
    AdminReservationReadSerializer,
    AdminReservationCreateSerializer,
    AdminReservationCreateResponseSerializer,
    AdminReservationUpdateSerializer,
    UserTypeAdminSerializer,
    AdminOtaRoomMappingSerializer,
)
from . import services
from . import system_health as sys_health
from .models import SystemAlert
from .filters import (
    AdminBookingFilter,
    AdminRoomFilter,
    AdminRoomTypeFilter,
    AdminAmenityFilter,
    AdminBuildingFilter,
    AdminFloorFilter,
    AdminRoomPlatformFilter,
    AdminCustomerFilter,
    AdminEmployeeFilter,
)
from apps.bookings.serializers import CancellationSerializer
from apps.rooms.inventory_import import (
    commit_inventory_import,
    export_rooms_csv,
    import_replace_mode,
    merge_import_commit_options,
    normalize_import_options,
    parse_rate_spreadsheet_with_meta,
    preview_inventory_import,
    rooms_with_active_reservations,
)
from apps.admin.room_inventory_signals import broadcast_admin_inventory_changed
from apps.rooms.views import FEATURED_ROOMS_CACHE_KEY
from apps.rooms.serializers import (
    RoomListSerializer,
    RoomDetailSerializer,
    RoomCreateUpdateSerializer,
    RoomTypeSerializer,
)

# Cache keys for settings (no model)
ADMIN_SETTINGS_CACHE_PREFIX = "admin_settings:"
ADMIN_SETTINGS_TTL = 86400 * 7  # 7 days

logger = logging.getLogger(__name__)

# Booking.com spreadsheet bulk import (admin UI): preview cached then commit.
BOOKING_COM_IMPORT_CACHE_PREFIX = "admin_booking_xls_preview:"
BOOKING_COM_IMPORT_CACHE_TTL = 30 * 60
BOOKING_COM_IMPORT_MAX_BYTES = 15 * 1024 * 1024
BOOKING_COM_IMPORT_EXTS = frozenset({".xls", ".xlsx", ".xlsm", ".csv"})
BOOKING_COM_IMPORT_PREVIEW_ROW_CAP = 500
BOOKING_COM_IMPORT_MAX_CACHE_ROWS = 8000

ROOM_IMPORT_CACHE_PREFIX = "admin_room_import:"
ROOM_IMPORT_CACHE_TTL = 30 * 60
ROOM_IMPORT_MAX_BYTES = 10 * 1024 * 1024


def _room_import_preview_dir() -> Path:
    base = Path(getattr(settings, "BASE_DIR", Path.cwd()))
    return base / "tmp" / "room_import_previews"


def _save_room_import_preview(token: str, payload: dict) -> None:
    """Filesystem fallback when Redis cache is unavailable or lost between workers."""
    try:
        directory = _room_import_preview_dir()
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f"{token}.json"
        path.write_text(json.dumps(payload), encoding="utf-8")
    except Exception:
        logger.warning("Room import preview file write failed (token=%s)", token[:8], exc_info=True)


def _load_room_import_preview(token: str) -> dict | None:
    try:
        path = _room_import_preview_dir() / f"{token}.json"
        if not path.is_file():
            return None
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        logger.warning("Room import preview file read failed (token=%s)", token[:8], exc_info=True)
        return None


def _delete_room_import_preview(token: str) -> None:
    try:
        path = _room_import_preview_dir() / f"{token}.json"
        path.unlink(missing_ok=True)
    except Exception:
        logger.debug("Room import preview file delete failed (token=%s)", token[:8], exc_info=True)


def _catalog_rows_from_cache_payload(raw_catalog: list) -> list:
    catalog = []
    for row in raw_catalog:
        if not row or len(row) < 8:
            continue
        catalog.append(
            (
                row[0],
                int(row[1]),
                Decimal(str(row[2])),
                row[3],
                row[4],
                int(row[5]),
                Decimal(str(row[6])),
                int(row[7]),
            )
        )
    return catalog


AMENITIES_LIST_CACHE_KEY = "rooms:amenities:list:v4"


def _invalidate_amenity_catalog_cache() -> None:
    cache.delete(AMENITIES_LIST_CACHE_KEY)


def _invalidate_room_inventory_cache(reason: str = "update") -> None:
    cache.delete(FEATURED_ROOMS_CACHE_KEY)
    _invalidate_amenity_catalog_cache()
    broadcast_admin_inventory_changed(reason)


def _booking_import_preview_cell(v) -> str:
    if v is None:
        return ""
    s = str(v).strip() if not isinstance(v, (dict, list)) else str(v)
    return s if len(s) <= 800 else s[:800] + "…"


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

    @action(detail=False, methods=["get"], url_path="reservations-trend")
    def reservations_trend(self, request):
        """Alias for bookings-trend (same data; reservation terminology)."""
        data = services.get_bookings_trend(use_cache=True)
        return _api_response(success=True, data=data)

    @action(detail=False, methods=["get"], url_path="import-booking-stats")
    def import_booking_stats(self, request):
        """Counts for Booking.com–imported users and OTA reservations (admin dashboard)."""
        q = User.objects.filter(auth_provider=AuthProvider.BOOKING_COM.value)
        data = {
            "booking_com_user_accounts": q.count(),
            "password_reset_pending": q.filter(is_verified=False).count(),
            "booking_com_reservations": Booking.objects.filter(
                ota_source=OTA_SOURCE_BOOKING_COM
            ).count(),
        }
        return _api_response(success=True, data=data)


# --------------- Reservation / legacy Booking Management ---------------


class AdminBookingViewSet(
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.ReadOnlyModelViewSet,
):
    """GET /bookings/ or /reservations/, POST create, PATCH update; status, refund, export, release-hold, staff confirm."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    # Search is handled only by AdminBookingFilter.search (notes, guest JSON, phones, dates, etc.).
    # DRF SearchFilter is omitted: it shares the same `search` query param and would AND with a
    # narrower set of fields, dropping rows that matched only guest notes / phone digits.
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = AdminBookingFilter
    ordering_fields = [
        "id",
        "check_in",
        "check_out",
        "total_payment",
        "creation_date",
        "created_at",
        "updated_at",
        "actually_paid",
    ]
    ordering = ["-check_in"]

    def get_queryset(self):
        return Booking.objects.select_related(
            "room",
            "room__room_type",
            "room__room_status",
            "platform",
            "user",
            "cancelation_reason",
        ).order_by("-check_in")

    def get_serializer_class(self):
        if getattr(self, "action", None) == "create":
            return AdminReservationCreateSerializer
        return AdminReservationReadSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                reservation = serializer.save()
                # Same queryset as list/retrieve (stable joins); lightweight serializer avoids nested Room 500s.
                reservation = self.get_queryset().get(pk=reservation.pk)
                read = AdminReservationCreateResponseSerializer(reservation, context={"request": request})
                payload = read.data
        except IntegrityError as exc:
            return _api_response(
                success=False,
                data=None,
                message=str(exc) or "Could not create reservation (database constraint).",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as exc:
            logger.exception("Admin reservation create failed: %s", exc)
            detail = str(exc) if settings.DEBUG else "Could not create the reservation. Please try again or contact support."
            return _api_response(
                success=False,
                data=None,
                message=detail,
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        else:
            try:
                from apps.emails.tasks import send_booking_confirmation, send_guest_booking_confirmation

                if reservation.is_guest:
                    send_guest_booking_confirmation.delay(reservation.id)
                else:
                    send_booking_confirmation.delay(reservation.id)
            except Exception:
                logger.warning("admin_reservation_create_email_schedule_failed", exc_info=True)
        return _api_response(
            success=True,
            data=payload,
            message="Reservation created.",
            status_code=status.HTTP_201_CREATED,
        )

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
        return _api_response(success=True, data=AdminReservationReadSerializer(instance).data)

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = AdminReservationUpdateSerializer(
            instance,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                booking = serializer.save()
                booking = self.get_queryset().get(pk=booking.pk)
        except serializers.ValidationError:
            raise
        except Exception as exc:
            logger.exception("Admin reservation update failed: %s", exc)
            detail = str(exc) if settings.DEBUG else "Could not update the reservation."
            return _api_response(success=False, data=None, message=detail, status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)
        if getattr(settings, "EMAIL_NOTIFY_BOOKING_UPDATES", True):
            try:
                from apps.emails.tasks import send_booking_updated

                send_booking_updated.delay(booking.id, "")
            except Exception:
                logger.warning("admin_reservation_update_email_schedule_failed", exc_info=True)
        return _api_response(
            success=True,
            data=AdminReservationReadSerializer(booking, context={"request": request}).data,
            message="Reservation updated.",
        )

    def update(self, request, *args, **kwargs):
        """PUT behaves like PATCH (partial update)."""
        kwargs["partial"] = True
        return self.partial_update(request, *args, **kwargs)

    @action(detail=True, methods=["put"], url_path="status")
    def update_status(self, request, id=None):
        booking = self.get_object()
        ser = BookingStatusUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        st = ser.validated_data["_resolved_status"]
        was_confirmed = bool(booking.confirmed)
        if st == "cancelled":
            booking.canceled = True
            booking.cancelation_date = timezone.now()
            booking.save(update_fields=["canceled", "cancelation_date"])
            try:
                refund_info = CancellationSerializer.get_refund_for_reservation(booking)
                from apps.emails.tasks import send_booking_cancellation

                send_booking_cancellation.delay(booking.id, float(refund_info.get("refund_amount") or 0))
            except Exception:
                logger.warning("admin_status_cancel_email_failed", exc_info=True)
        elif st == "confirmed":
            booking.confirmed = True
            booking.confirmation_date = timezone.now()
            booking.save(update_fields=["confirmed", "confirmation_date"])
            if not was_confirmed:
                try:
                    from apps.emails.tasks import send_booking_confirmed

                    send_booking_confirmed.delay(booking.id)
                except Exception:
                    logger.warning("admin_status_confirm_email_failed", exc_info=True)
        elif st == "completed":
            booking.confirmed = True
            booking.save(update_fields=["confirmed"])
        booking.refresh_from_db()
        return _api_response(
            success=True,
            data=AdminReservationReadSerializer(booking).data,
            message="Status updated.",
        )

    @action(detail=True, methods=["post"], url_path="release-hold")
    def release_hold(self, request, id=None):
        booking = self.get_object()
        booking.hold = False
        booking.holding_date = None
        booking.held_by = ""
        booking.save(update_fields=["hold", "holding_date", "held_by"])
        booking.refresh_from_db()
        return _api_response(
            success=True,
            data=AdminReservationReadSerializer(booking).data,
            message="Hold released.",
        )

    @action(detail=True, methods=["post"], url_path="confirm")
    def staff_confirm(self, request, id=None):
        """Mark reservation confirmed (admin); does not verify payment gateway."""
        booking = self.get_object()
        if booking.canceled:
            return _api_response(
                success=False,
                data=None,
                message="Reservation is canceled.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        already = bool(booking.confirmed)
        booking.confirmed = True
        if not booking.confirmation_date:
            booking.confirmation_date = timezone.now()
        booking.save(update_fields=["confirmed", "confirmation_date"])
        booking.refresh_from_db()
        if not already:
            try:
                from apps.emails.tasks import send_booking_confirmed

                send_booking_confirmed.delay(booking.id)
            except Exception:
                logger.warning("admin_staff_confirm_email_failed", exc_info=True)
        return _api_response(
            success=True,
            data=AdminReservationReadSerializer(booking).data,
            message="Reservation confirmed.",
        )

    @action(detail=True, methods=["post"], url_path="refund")
    def refund(self, request, id=None):
        booking = self.get_object()
        if booking.canceled:
            return _api_response(success=False, data=None, message="Reservation is already canceled.", status_code=status.HTTP_400_BAD_REQUEST)
        refund_info = CancellationSerializer.get_refund_for_reservation(booking)
        payment = Payment.objects.filter(booking=booking, status="success").order_by("-created_at").first()
        if not payment:
            return _api_response(success=False, data=None, message="No successful payment found.", status_code=status.HTTP_400_BAD_REQUEST)
        ok, msg = process_refund(str(payment.uuid), amount=refund_info["refund_amount"])
        if not ok:
            return _api_response(success=False, data=None, message=msg or "Refund failed.", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
        booking.canceled = True
        booking.cancelation_date = timezone.now()
        booking.save(update_fields=["canceled", "cancelation_date"])
        booking.refresh_from_db()
        return _api_response(
            success=True,
            data={"reservation": AdminReservationReadSerializer(booking).data, "refund": refund_info},
            message="Refund processed.",
        )

    def import_booking_com_preview(self, request):
        """POST multipart ``file`` — parse Booking.com export; cache rows for ``import_booking_com_commit``."""
        fp = request.FILES.get("file")
        if not fp:
            return _api_response(
                success=False,
                data=None,
                message="Missing file field `file`.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        name = (getattr(fp, "name", "") or "export.xls").strip()
        ext = Path(name).suffix.lower()
        if ext not in BOOKING_COM_IMPORT_EXTS:
            return _api_response(
                success=False,
                data=None,
                message=f"Unsupported type {ext!r}. Allowed: {', '.join(sorted(BOOKING_COM_IMPORT_EXTS))}.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if getattr(fp, "size", 0) > BOOKING_COM_IMPORT_MAX_BYTES:
            return _api_response(
                success=False,
                data=None,
                message="File too large (max 15 MB).",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            raw = fp.read()
        except Exception as exc:
            logger.warning("booking_com_import_read_failed: %s", exc)
            return _api_response(
                success=False,
                data=None,
                message="Could not read the uploaded file.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if len(raw) > BOOKING_COM_IMPORT_MAX_BYTES:
            return _api_response(
                success=False,
                data=None,
                message="File too large (max 15 MB).",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if not raw:
            return _api_response(
                success=False,
                data=None,
                message="Empty file.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            records, warnings = parse_booking_spreadsheet_upload(name, raw)
        except ValueError as exc:
            return _api_response(
                success=False,
                data=None,
                message=str(exc),
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as exc:
            logger.exception("booking_com_import_parse_failed: %s", exc)
            detail = (
                str(exc)
                if settings.DEBUG
                else "Could not parse this file. Use a Booking.com export (.xls, .xlsx, or .csv)."
            )
            return _api_response(
                success=False,
                data=None,
                message=detail,
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if len(records) > BOOKING_COM_IMPORT_MAX_CACHE_ROWS:
            return _api_response(
                success=False,
                data=None,
                message=(
                    f"This file has {len(records)} importable rows; the maximum per upload is "
                    f"{BOOKING_COM_IMPORT_MAX_CACHE_ROWS}. Split the file or use "
                    "`python manage.py import_booking_com_xls`."
                ),
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            )
        preview_id = str(uuid.uuid4())
        cache_key = f"{BOOKING_COM_IMPORT_CACHE_PREFIX}{preview_id}"
        cache.set(
            cache_key,
            {
                "user_id": request.user.id,
                "records": records,
                "warnings": warnings,
                "filename": name[:500],
            },
            BOOKING_COM_IMPORT_CACHE_TTL,
        )
        preview_rows = []
        cap = min(len(records), BOOKING_COM_IMPORT_PREVIEW_ROW_CAP)
        preview_column_keys: list[str] = []
        seen_keys: set[str] = set()
        for rec in records[:cap]:
            for k in rec.keys():
                if k not in seen_keys:
                    seen_keys.add(k)
                    preview_column_keys.append(k)
        for rec in records[:cap]:
            preview_rows.append({k: _booking_import_preview_cell(rec.get(k)) for k in preview_column_keys})
        est_txn = 0
        for rec in records:
            st = (rec.get("reservation_status") or "").strip().lower()
            if "cancel" not in st and st not in {"no_show", "cancelled", "canceled", "fraudulent"}:
                est_txn += 1
        # Rough unique-guest estimate for UI summary (actual users depend on create_users + get_or_create).
        guest_keys = set()
        for rec in records:
            g = (rec.get("guest_name") or "").strip().lower()
            p = (rec.get("guest_phone") or "").strip()
            guest_keys.add((g, p))
        est_unique = len(guest_keys)
        return _api_response(
            success=True,
            data={
                "preview_id": preview_id,
                "filename": name,
                "total_rows": len(records),
                "preview_rows": preview_rows,
                "preview_column_keys": preview_column_keys,
                "warnings": warnings[:200],
                "preview_row_cap": BOOKING_COM_IMPORT_PREVIEW_ROW_CAP,
                "estimated_transactions": est_txn,
                "estimated_guest_rows": len(records),
                "estimated_users": est_unique,
            },
        )

    def import_booking_com_commit(self, request):
        """POST JSON ``{ preview_id }`` — upsert rows from a prior preview (same user, cache TTL)."""
        preview_id = (request.data.get("preview_id") or "").strip()
        if not preview_id:
            return _api_response(
                success=False,
                data=None,
                message="Missing preview_id.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            uuid.UUID(preview_id)
        except ValueError:
            return _api_response(
                success=False,
                data=None,
                message="Invalid preview_id.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        cache_key = f"{BOOKING_COM_IMPORT_CACHE_PREFIX}{preview_id}"
        payload = cache.get(cache_key)
        if not payload or payload.get("user_id") != request.user.id:
            return _api_response(
                success=False,
                data=None,
                message="Preview expired or not found. Upload the file again.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        records = payload.get("records") or []
        filename = payload.get("filename") or "import"
        body = request.data if isinstance(request.data, dict) else {}
        create_users = bool(body.get("create_users", True))
        create_transactions = bool(body.get("create_transactions", True))
        force = bool(body.get("force", True))
        skip_if_exists = not force

        platform = get_or_create_booking_platform()
        bulk_ctx = build_ota_bulk_import_context(platform)
        created = 0
        updated = 0
        err = 0
        skipped = 0
        err_msgs: list[str] = []
        row_results: list[dict] = []
        stats = {
            "users_created": 0,
            "transactions_created": 0,
            "transactions_synced": 0,
            "transactions_deleted": 0,
        }
        for row_num, rec in enumerate(records, start=1):
            rd = dict(rec)
            rd["ota_import_file"] = filename
            rd["ota_import_source"] = "booking.com_xls_admin_ui"
            rid = str(rd.get("reservation_id", "") or "").strip() or "?"
            try:
                obj, was_created = upsert_reservation_from_record(
                    rd,
                    platform=platform,
                    bulk=bulk_ctx,
                    create_user=create_users,
                    create_transaction_log=create_transactions,
                    skip_if_exists=skip_if_exists,
                    stats=stats,
                )
                if was_created:
                    created += 1
                    row_results.append(
                        {
                            "row": row_num,
                            "booking_com_id": rid,
                            "status": "created",
                            "reservation_id": obj.id,
                        }
                    )
                else:
                    if skip_if_exists:
                        skipped += 1
                        row_results.append(
                            {
                                "row": row_num,
                                "booking_com_id": rid,
                                "status": "skipped",
                                "detail": "Reservation already exists for this Booking.com id",
                            }
                        )
                    else:
                        updated += 1
                        row_results.append(
                            {
                                "row": row_num,
                                "booking_com_id": rid,
                                "status": "updated",
                                "reservation_id": obj.id,
                            }
                        )
            except Exception as exc:
                err += 1
                msg = f"Row {row_num} (id {rid}): {exc}"
                err_msgs.append(msg)
                row_results.append(
                    {
                        "row": row_num,
                        "booking_com_id": rid,
                        "status": "error",
                        "detail": str(exc),
                    }
                )
                # WARNING so default logging shows failures without needing DEBUG.
                logger.warning("booking_com_import_row_error %s", msg)
                logger.debug("booking_com_import_row_error detail", exc_info=True)
        cache.delete(cache_key)
        return _api_response(
            success=True,
            data={
                "created": created,
                "updated": updated,
                "skipped": skipped,
                "errors": err,
                "error_messages": err_msgs[:800],
                "row_results": row_results,
                "users_created": stats.get("users_created", 0),
                "transactions_created": stats.get("transactions_created", 0),
                "transactions_synced": stats.get("transactions_synced", 0),
                "transactions_deleted": stats.get("transactions_deleted", 0),
            },
            message=f"Done: {created} created, {updated} updated, {skipped} skipped, {err} errors.",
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
    room_type_name = room.room_type.type if room and getattr(room, "room_type", None) else ""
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


def _export_transactions_csv(queryset):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "id",
            "reservation_id",
            "transaction_type",
            "transaction_source",
            "amount",
            "creation_date",
            "created_by",
        ]
    )
    for row in queryset:
        writer.writerow(
            [
                row.id,
                row.reservation_id,
                getattr(row.transaction_type, "type", "") if row.transaction_type_id else "",
                getattr(row.transaction_source, "source", "") if row.transaction_source_id else "",
                row.amount,
                row.creation_date.isoformat() if row.creation_date else "",
                row.created_by or "",
            ]
        )
    resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="transactions_export.csv"'
    return resp


def _export_transactions_excel(queryset):
    try:
        from openpyxl import Workbook
    except ImportError:
        return _export_transactions_csv(queryset)
    wb = Workbook()
    ws = wb.active
    ws.title = "Transactions"
    ws.append(
        [
            "id",
            "reservation_id",
            "transaction_type",
            "transaction_source",
            "amount",
            "creation_date",
            "created_by",
        ]
    )
    for row in queryset:
        ws.append(
            [
                row.id,
                row.reservation_id,
                getattr(row.transaction_type, "type", "") if row.transaction_type_id else "",
                getattr(row.transaction_source, "source", "") if row.transaction_source_id else "",
                float(row.amount),
                row.creation_date.isoformat() if row.creation_date else "",
                row.created_by or "",
            ]
        )
    buffer = io.BytesIO()
    wb.save(buffer)
    resp = HttpResponse(buffer.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = 'attachment; filename="transactions_export.xlsx"'
    return resp


REVENUE_EXPORT_ALL_COLUMNS = [
    "date",
    "room_number",
    "guest_name",
    "check_in_date",
    "check_out_date",
    "nights",
    "room_charges",
    "taxes",
    "total_amount",
    "payment_method",
    "payment_status",
]

OCCUPANCY_EXPORT_ALL_COLUMNS = [
    "date_range",
    "overall_rate",
    "room_type",
    "room_nights_booked",
    "room_nights_available",
]

CUSTOMER_EXPORT_ALL_COLUMNS = [
    "customer_name",
    "email",
    "phone",
    "registration_date",
    "total_bookings",
    "total_spent",
    "last_booking_date",
    "status",
]


def _revenue_booking_row(b, columns):
    room = b.room if getattr(b, "room_id", None) else None
    user = b.user if getattr(b, "user_id", None) else None
    guest_name = (b.guest_name or "") if getattr(b, "guest_name", None) is not None else (
        f"{getattr(user, 'first_name', '')} {getattr(user, 'last_name', '')}".strip() or (user.email if user else "")
    )
    nights = 0
    if b.check_out and b.check_in:
        nights = max(0, (b.check_out - b.check_in).days)
    pay_st = getattr(b.payment_status, "value", b.payment_status)
    value_map = {
        "date": str(b.check_in),
        "room_number": room.room_number if room else "",
        "guest_name": guest_name,
        "check_in_date": str(b.check_in),
        "check_out_date": str(b.check_out),
        "nights": str(nights),
        "room_charges": str(b.total_payment),
        "taxes": "",
        "total_amount": str(b.total_payment),
        "payment_method": "",
        "payment_status": str(pay_st or ""),
    }
    return [value_map.get(col, "") for col in columns]


def _export_revenue_bookings_csv(queryset, columns=None):
    if not columns:
        columns = REVENUE_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in REVENUE_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = REVENUE_EXPORT_ALL_COLUMNS
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(columns)
    for b in queryset.select_related("room", "room__room_type", "user"):
        writer.writerow(_revenue_booking_row(b, columns))
    resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="revenue_report.csv"'
    return resp


def _export_revenue_bookings_excel(queryset, columns=None):
    if not columns:
        columns = REVENUE_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in REVENUE_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = REVENUE_EXPORT_ALL_COLUMNS
    try:
        from openpyxl import Workbook
    except ImportError:
        return _export_revenue_bookings_csv(queryset, columns)
    wb = Workbook()
    ws = wb.active
    ws.title = "Revenue"
    ws.append(columns)
    for b in queryset.select_related("room", "room__room_type", "user"):
        ws.append(_revenue_booking_row(b, columns))
    buffer = io.BytesIO()
    wb.save(buffer)
    resp = HttpResponse(
        buffer.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    resp["Content-Disposition"] = 'attachment; filename="revenue_report.xlsx"'
    return resp


def _export_revenue_bookings_pdf(queryset, columns=None):
    if not columns:
        columns = REVENUE_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in REVENUE_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = REVENUE_EXPORT_ALL_COLUMNS
    try:
        from reportlab.lib import colors as rl_colors
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    except ImportError:
        return HttpResponse("PDF export requires reportlab.", status=501)
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    data = [list(columns)]
    for b in queryset.select_related("room", "room__room_type", "user"):
        data.append(_revenue_booking_row(b, columns))
    t = Table(data)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), rl_colors.grey),
                ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.whitesmoke),
            ]
        )
    )
    doc.build([t])
    resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="revenue_report.pdf"'
    return resp


def _occupancy_export_rows(start, end):
    """Same logic as AdminReportViewSet.occupancy — one summary row + per room type."""
    days = (end - start).days or 1
    total_rooms = Room.objects.count()
    room_nights_avail = total_rooms * days
    booked = Booking.objects.filter(canceled=False).filter(
        check_in__lt=end + timedelta(days=1),
        check_out__gt=start,
    )
    rn = 0
    for b in booked.only("check_in", "check_out"):
        in_s = max(b.check_in, start)
        out_e = min(b.check_out, end + timedelta(days=1))
        if out_e > in_s:
            rn += (out_e - in_s).days
    overall_rate = round((rn / room_nights_avail) * 100, 2) if room_nights_avail else 0.0
    rows = [
        {
            "date_range": f"{start} → {end}",
            "overall_rate": f"{overall_rate}%",
            "room_type": "All types",
            "room_nights_booked": str(rn),
            "room_nights_available": str(room_nights_avail),
        }
    ]
    for rt in RoomType.objects.all():
        rooms = Room.objects.filter(room_type=rt)
        cnt = rooms.count()
        if cnt == 0:
            continue
        rn_rt = cnt * days
        b_rt = booked.filter(room__room_type=rt)
        rn_b = 0
        for b in b_rt.only("check_in", "check_out"):
            in_s = max(b.check_in, start)
            out_e = min(b.check_out, end + timedelta(days=1))
            if out_e > in_s:
                rn_b += (out_e - in_s).days
        occ = round((rn_b / rn_rt) * 100, 2) if rn_rt else 0.0
        avail = max(0, rn_rt - rn_b)
        rows.append(
            {
                "date_range": "—",
                "overall_rate": f"{occ}%",
                "room_type": rt.type,
                "room_nights_booked": str(rn_b),
                "room_nights_available": str(avail),
            }
        )
    return rows


def _export_occupancy_csv(start, end, columns=None):
    if not columns:
        columns = OCCUPANCY_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in OCCUPANCY_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = OCCUPANCY_EXPORT_ALL_COLUMNS
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(columns)
    for row in _occupancy_export_rows(start, end):
        writer.writerow([row.get(c, "") for c in columns])
    resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="occupancy_report.csv"'
    return resp


def _export_occupancy_excel(start, end, columns=None):
    if not columns:
        columns = OCCUPANCY_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in OCCUPANCY_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = OCCUPANCY_EXPORT_ALL_COLUMNS
    try:
        from openpyxl import Workbook
    except ImportError:
        return _export_occupancy_csv(start, end, columns)
    wb = Workbook()
    ws = wb.active
    ws.title = "Occupancy"
    ws.append(columns)
    for row in _occupancy_export_rows(start, end):
        ws.append([row.get(c, "") for c in columns])
    buffer = io.BytesIO()
    wb.save(buffer)
    resp = HttpResponse(
        buffer.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    resp["Content-Disposition"] = 'attachment; filename="occupancy_report.xlsx"'
    return resp


def _export_occupancy_pdf(start, end, columns=None):
    if not columns:
        columns = OCCUPANCY_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in OCCUPANCY_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = OCCUPANCY_EXPORT_ALL_COLUMNS
    try:
        from reportlab.lib import colors as rl_colors
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    except ImportError:
        return HttpResponse("PDF export requires reportlab.", status=501)
    data = [list(columns)]
    for row in _occupancy_export_rows(start, end):
        data.append([row.get(c, "") for c in columns])
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    t = Table(data)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), rl_colors.grey),
                ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.whitesmoke),
            ]
        )
    )
    doc.build([t])
    resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="occupancy_report.pdf"'
    return resp


def _customer_user_row(u, columns):
    name = f"{getattr(u, 'first_name', '')} {getattr(u, 'last_name', '')}".strip() or (u.email or "")
    spent = getattr(u, "total_spent", None) or 0
    last_b = getattr(u, "last_booking", None)
    value_map = {
        "customer_name": name,
        "email": u.email or "",
        "phone": getattr(u, "phone", "") or "",
        "registration_date": u.date_joined.date().isoformat() if getattr(u, "date_joined", None) else "",
        "total_bookings": str(getattr(u, "booking_count", 0) or 0),
        "total_spent": str(spent),
        "last_booking_date": str(last_b) if last_b else "",
        "status": "Active" if u.is_active else "Blocked",
    }
    return [value_map.get(col, "") for col in columns]


def _customers_export_queryset():
    cust_label = ROLE_SLUG_TO_DISPLAY[UserRole.CUSTOMER.value]
    return (
        User.objects.filter(user_type__type=cust_label)
        .select_related("user_type")
        .annotate(
            booking_count=Count("reservations", filter=Q(reservations__canceled=False), distinct=True),
            total_spent=Sum("reservations__total_payment", filter=Q(reservations__canceled=False)),
            last_booking=Max("reservations__check_in", filter=Q(reservations__canceled=False)),
        )
        .order_by("-created_at")[:5000]
    )


def _export_customers_csv(columns=None):
    if not columns:
        columns = CUSTOMER_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in CUSTOMER_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = CUSTOMER_EXPORT_ALL_COLUMNS
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(columns)
    for u in _customers_export_queryset():
        writer.writerow(_customer_user_row(u, columns))
    resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
    resp["Content-Disposition"] = 'attachment; filename="customers_report.csv"'
    return resp


def _export_customers_excel(columns=None):
    if not columns:
        columns = CUSTOMER_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in CUSTOMER_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = CUSTOMER_EXPORT_ALL_COLUMNS
    try:
        from openpyxl import Workbook
    except ImportError:
        return _export_customers_csv(columns)
    wb = Workbook()
    ws = wb.active
    ws.title = "Customers"
    ws.append(columns)
    for u in _customers_export_queryset():
        ws.append(_customer_user_row(u, columns))
    buffer = io.BytesIO()
    wb.save(buffer)
    resp = HttpResponse(
        buffer.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    resp["Content-Disposition"] = 'attachment; filename="customers_report.xlsx"'
    return resp


def _export_customers_pdf(columns=None):
    if not columns:
        columns = CUSTOMER_EXPORT_ALL_COLUMNS
    else:
        columns = [c for c in CUSTOMER_EXPORT_ALL_COLUMNS if c in columns]
    if not columns:
        columns = CUSTOMER_EXPORT_ALL_COLUMNS
    try:
        from reportlab.lib import colors as rl_colors
        from reportlab.lib.pagesizes import letter, landscape
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    except ImportError:
        return HttpResponse("PDF export requires reportlab.", status=501)
    data = [list(columns)]
    for u in _customers_export_queryset():
        data.append(_customer_user_row(u, columns))
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(letter))
    t = Table(data)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), rl_colors.grey),
                ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.whitesmoke),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]
        )
    )
    doc.build([t])
    resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="customers_report.pdf"'
    return resp


def _export_transactions_pdf(queryset):
    try:
        from reportlab.lib import colors as rl_colors
        from reportlab.lib.pagesizes import letter, landscape
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    except ImportError:
        return HttpResponse("PDF export requires reportlab.", status=501)
    headers = [
        "id",
        "reservation_id",
        "transaction_type",
        "transaction_source",
        "amount",
        "creation_date",
        "created_by",
    ]
    data = [headers]
    for row in queryset:
        data.append(
            [
                str(row.id),
                str(row.reservation_id),
                getattr(row.transaction_type, "type", "") if row.transaction_type_id else "",
                getattr(row.transaction_source, "source", "") if row.transaction_source_id else "",
                str(row.amount),
                row.creation_date.isoformat() if row.creation_date else "",
                row.created_by or "",
            ]
        )
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(letter))
    t = Table(data)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), rl_colors.grey),
                ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.whitesmoke),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]
        )
    )
    doc.build([t])
    resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    resp["Content-Disposition"] = 'attachment; filename="transactions_report.pdf"'
    return resp


# --------------- Room Management ---------------


def _room_delete_blocked_message(exc: Exception) -> str | None:
    """Map FK/restrict delete errors to a user-facing bookings/reservations message."""
    text = str(exc).lower()
    if (
        "reservation" in text
        or "booking" in text
        or "restricted foreign keys" in text
        or isinstance(exc, ProtectedError)
    ):
        return (
            "Cannot delete this room while bookings or other records still reference it. "
            "Cancel or reassign related reservations first."
        )
    return None


class AdminRoomViewSet(viewsets.ModelViewSet):
    """GET /rooms/, GET /rooms/{id}/, POST /rooms/, PUT/PATCH /rooms/{id}/, DELETE /rooms/{id}/, PUT /rooms/{id}/status/, POST /rooms/bulk-update/, POST /rooms/{id}/maintenance/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminRoomFilter
    search_fields = ["room_number", "room_name"]
    ordering_fields = [
        "room_number",
        "floor_number",
        "websites_price_per_night",
        "capacity",
        "created_at",
        "is_available",
    ]
    ordering = ["floor_number", "room_number"]

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

    def get_queryset(self):
        # Room has images + FKs; amenities merge `room_amenity` + OTA `room_platforms` flags in serializers.
        any_res = Reservation.objects.filter(room_id=OuterRef("pk"))
        active_res = Reservation.objects.filter(room_id=OuterRef("pk"), canceled=False)
        return (
            Room.objects.select_related("room_type", "room_status", "building")
            .prefetch_related("images", "room_platforms")
            .annotate(
                _has_any_reservations=Exists(any_res),
                _has_active_reservations=Exists(active_res),
            )
        )

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return RoomCreateUpdateSerializer
        if self.action == "retrieve":
            return RoomDetailSerializer
        if self.action == "list":
            return AdminRoomListSerializer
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
        return _api_response(success=True, data=AdminRoomDetailSerializer(instance).data)

    def create(self, request, *args, **kwargs):
        ser = RoomCreateUpdateSerializer(data=request.data)
        if not ser.is_valid():
            return _api_response(
                success=False,
                data=ser.errors,
                message="Validation failed. Check the errors and try again.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            room = ser.save()
        except IntegrityError as exc:
            logger.warning("admin room create integrity: %s", exc)
            return _api_response(
                success=False,
                data={"detail": "duplicate_key", "hint": "rooms_id_sequence"},
                message=(
                    "Could not assign a new room id (database sequence out of sync). "
                    "Run migrations or ask a developer to reset the rooms id sequence."
                ),
                status_code=status.HTTP_409_CONFLICT,
            )
        room = (
            Room.objects.select_related("room_type", "room_status", "building")
            .prefetch_related("images")
            .get(pk=room.pk)
        )
        try:
            from apps.emails.tasks import send_internal_room_catalog

            send_internal_room_catalog.delay(room.pk, "created")
        except Exception:
            logger.warning("admin_room_created_internal_email_failed", exc_info=True)
        _invalidate_room_inventory_cache("create")
        return _api_response(
            success=True,
            data=RoomDetailSerializer(room).data,
            message="Room created.",
            status_code=status.HTTP_201_CREATED,
        )
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        instance = Room.objects.select_related("room_type", "room_status", "building").get(pk=instance.pk)
        from apps.rooms.internal_alerts import room_catalog_diff_lines, room_catalog_snapshot

        before = room_catalog_snapshot(instance)
        ser = RoomCreateUpdateSerializer(instance, data=request.data, partial=partial)
        if not ser.is_valid():
            return _api_response(
                success=False,
                data=ser.errors,
                message="Validation failed. Check the errors and try again.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        room = ser.save()
        room = (
            Room.objects.select_related("room_type", "room_status", "building")
            .prefetch_related("images")
            .get(pk=room.pk)
        )
        if getattr(settings, "EMAIL_INTERNAL_ROOM_UPDATES", True):
            lines = room_catalog_diff_lines(before, room_catalog_snapshot(room))
            if lines:
                try:
                    from apps.emails.tasks import send_internal_room_catalog

                    send_internal_room_catalog.delay(room.pk, "updated", "\n".join(lines))
                except Exception:
                    logger.warning("admin_room_updated_internal_email_failed", exc_info=True)
        _invalidate_room_inventory_cache("update")
        return _api_response(success=True, data=RoomDetailSerializer(room).data, message="Room updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        blocked_msg = (
            "Cannot delete this room while bookings or other records still reference it. "
            "Cancel or reassign related reservations first."
        )
        try:
            instance.delete()
        except ProtectedError as exc:
            logger.warning("admin room delete protected: %s", exc)
            return _api_response(
                success=False,
                data={"detail": "protected"},
                message=blocked_msg,
                status_code=status.HTTP_409_CONFLICT,
            )
        except IntegrityError as exc:
            logger.warning("admin room delete integrity: %s", exc)
            friendly = _room_delete_blocked_message(exc)
            if friendly:
                return _api_response(
                    success=False,
                    data={"detail": "protected"},
                    message=friendly,
                    status_code=status.HTTP_409_CONFLICT,
                )
            return _api_response(
                success=False,
                data={"detail": "integrity"},
                message="Could not delete this room due to database constraints.",
                status_code=status.HTTP_409_CONFLICT,
            )
        except db_utils.ProgrammingError as exc:
            logger.warning("admin room delete programming: %s", exc)
            err_text = str(exc).lower()
            if "maintenance_schedule" in err_text or "does not exist" in err_text:
                return _api_response(
                    success=False,
                    data={"detail": "maintenance_table_missing"},
                    message=(
                        "Cannot delete this room: the maintenance_schedule table is missing. "
                        "Run database migrations (python manage.py migrate maintenance) or contact support."
                    ),
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            return _api_response(
                success=False,
                data={"detail": "database_error"},
                message="Could not delete this room due to a database error. Contact support.",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        _invalidate_room_inventory_cache("delete")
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
            from apps.rooms.media_urls import storage_path_to_media_url

            urls.append(storage_path_to_media_url(saved))
        return _api_response(success=True, data={"urls": urls}, message="Uploaded.")

    @action(detail=True, methods=["put"], url_path="status")
    def update_status(self, request, id=None):
        room = self.get_object()
        ser = RoomStatusUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        slug = ser.validated_data["status"]
        try:
            rs = RoomStatus.objects.get(status=slug)
        except RoomStatus.DoesNotExist:
            return _api_response(
                success=False,
                data=None,
                message="Invalid room status.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        room.room_status = rs
        room.save(update_fields=["room_status_id"])
        from apps.bookings.signals_ws import send_room_availability_changed
        send_room_availability_changed(
            room.pk,
            (room.status or "").lower() == "available",
            "admin_status_update",
        )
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
        status_map = {"set_available": "available", "set_maintenance": "maintenance", "set_booked": "booked"}
        if action_name in status_map:
            slug = status_map[action_name]
            try:
                rs = RoomStatus.objects.get(status=slug)
            except RoomStatus.DoesNotExist:
                return _api_response(
                    success=False,
                    data=None,
                    message="Invalid room status.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            updated = Room.objects.filter(pk__in=room_ids).update(room_status_id=rs.pk)
            from apps.bookings.signals_ws import send_room_availability_changed

            for rid in room_ids:
                send_room_availability_changed(rid, slug == "available", "admin_bulk_update")
        elif action_name == "set_price":
            updated = Room.objects.filter(pk__in=room_ids).update(
                websites_price_per_night=ser.validated_data["price"]
            )
        elif action_name == "deactivate":
            updated = Room.objects.filter(pk__in=room_ids).update(is_available=False)
        elif action_name == "activate":
            updated = Room.objects.filter(pk__in=room_ids).update(is_available=True)
        elif action_name == "assign_room_type":
            if not RoomType.objects.filter(pk=ser.validated_data["room_type_id"]).exists():
                return _api_response(
                    success=False,
                    message="Invalid room type.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            updated = Room.objects.filter(pk__in=room_ids).update(
                room_type_id=ser.validated_data["room_type_id"]
            )
        else:
            updated = 0
        _invalidate_room_inventory_cache("bulk_update")
        return _api_response(success=True, data={"updated_count": updated}, message=f"Updated {updated} rooms.")

    @action(detail=False, methods=["post"], url_path="bulk-delete")
    def bulk_delete(self, request):
        ser = BulkRoomDeleteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        room_ids = ser.validated_data["room_ids"]
        hard = ser.validated_data.get("hard_delete", False)
        blocked = set(rooms_with_active_reservations(room_ids))
        results = {"deactivated": 0, "deleted": 0, "blocked": list(blocked)}
        if hard:
            for rid in room_ids:
                if rid in blocked:
                    continue
                try:
                    Room.objects.filter(pk=rid).delete()
                    results["deleted"] += 1
                except (ProtectedError, IntegrityError):
                    blocked.add(rid)
            results["blocked"] = list(blocked)
        else:
            results["deactivated"] = Room.objects.filter(pk__in=room_ids).update(is_available=False)
        _invalidate_room_inventory_cache("bulk_delete")
        return _api_response(success=True, data=results, message="Bulk delete processed.")

    @action(detail=False, methods=["get"], url_path="floor-options")
    def floor_options(self, request):
        floors = (
            Room.objects.order_by("floor_number")
            .values_list("floor_number", flat=True)
            .distinct()
        )
        return _api_response(success=True, data=list(floors))

    @action(detail=False, methods=["get"], url_path="export")
    def export_inventory(self, request):
        qs = self.filter_queryset(self.get_queryset())
        csv_text = export_rooms_csv(qs)
        resp = HttpResponse(csv_text, content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="rooms_inventory.csv"'
        return resp

    @action(detail=False, methods=["post"], url_path="import/preview")
    def import_preview(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return _api_response(
                success=False,
                message="Upload a spreadsheet (file field).",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if upload.size > ROOM_IMPORT_MAX_BYTES:
            return _api_response(
                success=False,
                message="File too large.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        opts = RoomImportOptionsSerializer(data=request.data)
        opts.is_valid(raise_exception=True)
        options = normalize_import_options(dict(opts.validated_data))
        parsed = parse_rate_spreadsheet_with_meta(upload)
        catalog = parsed["catalog"]
        preview = preview_inventory_import(
            catalog=catalog,
            skip_existing=options["skip_existing"],
            deactivate_legacy=options["deactivate_legacy"],
            deactivate_non_catalog=options["deactivate_non_catalog"],
            parse_source=parsed.get("parse_source"),
            catalog_summary=parsed.get("catalog_summary"),
        )
        token = get_random_string(32)
        cache_key = f"{ROOM_IMPORT_CACHE_PREFIX}{token}"
        cache_payload = {
            "catalog": [[str(x) if isinstance(x, Decimal) else x for x in row] for row in catalog],
            "options": options,
        }
        cache.set(cache_key, cache_payload, ROOM_IMPORT_CACHE_TTL)
        _save_room_import_preview(token, cache_payload)
        if cache.get(cache_key) is None:
            logger.warning(
                "Room import preview cache write failed (token=%s). "
                "Commit must resend file + import options (USE_LOCAL_CACHE with multiple Gunicorn workers breaks cache).",
                token[:8],
            )
            preview["import_cache_ok"] = False
        else:
            preview["import_cache_ok"] = True
        preview["import_token"] = token
        return _api_response(success=True, data=preview, message="Import preview ready.")

    @action(detail=False, methods=["post"], url_path="import/commit")
    def import_commit(self, request):
        token = (request.data.get("import_token") or "").strip()
        req_opts = RoomImportOptionsSerializer(data=request.data, partial=True)
        req_opts.is_valid(raise_exception=True)
        request_options = dict(req_opts.validated_data)

        cached = cache.get(f"{ROOM_IMPORT_CACHE_PREFIX}{token}") if token else None
        if not cached and token:
            cached = _load_room_import_preview(token)
        if not cached:
            upload = request.FILES.get("file")
            if upload:
                parsed = parse_rate_spreadsheet_with_meta(upload)
                catalog = parsed["catalog"]
            else:
                return _api_response(
                    success=False,
                    message="Missing import_token or file.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            options = merge_import_commit_options(None, request_options)
        else:
            catalog = _catalog_rows_from_cache_payload(cached.get("catalog") or [])
            if not catalog:
                upload = request.FILES.get("file")
                if upload:
                    parsed = parse_rate_spreadsheet_with_meta(upload)
                    catalog = parsed["catalog"]
                else:
                    return _api_response(
                        success=False,
                        message="Import preview data is invalid or empty. Upload the file again.",
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
            options = merge_import_commit_options(cached.get("options"), request_options)
        options = normalize_import_options(options)
        logger.info(
            "Room import commit token=%s cached=%s replace=%s deactivate_non_catalog=%s skip_existing=%s",
            (token or "")[:8],
            bool(cached),
            import_replace_mode(options),
            options.get("deactivate_non_catalog"),
            options.get("skip_existing"),
        )
        try:
            result = commit_inventory_import(catalog=catalog, options=options)
        except Exception as exc:
            logger.exception("Room import commit failed")
            from django.db import ProgrammingError

            if isinstance(exc, (IntegrityError, ProgrammingError)):
                detail = str(exc).strip()
                message = (
                    "Import failed due to a database constraint (often a stale PostgreSQL sequence after restore). "
                    "On the server run: python manage.py fix_pg_sequences --import-only"
                )
                if detail:
                    message = f"{message} Detail: {detail[:400]}"
            else:
                message = f"Import failed: {exc}"
            return _api_response(
                success=False,
                message=message,
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        if token:
            cache.delete(f"{ROOM_IMPORT_CACHE_PREFIX}{token}")
            _delete_room_import_preview(token)
        _invalidate_room_inventory_cache("import")
        return _api_response(success=True, data=result, message="Import completed.")

    @action(detail=True, methods=["post"], url_path="maintenance")
    def schedule_maintenance(self, request, id=None):
        room = self.get_object()
        ser = ScheduleMaintenanceSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            MaintenanceSchedule.objects.create(
                room=room,
                scheduled_by=request.user,
                start_datetime=ser.validated_data["start_datetime"],
                end_datetime=ser.validated_data["end_datetime"],
                maintenance_type=ser.validated_data["maintenance_type"],
                notes=ser.validated_data.get("notes", ""),
            )
        except db_utils.OperationalError:
            return _api_response(
                success=False,
                data=None,
                message="Maintenance scheduling is unavailable (no maintenance_schedule table in this database).",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return _api_response(success=True, data=None, message="Maintenance scheduled.", status_code=status.HTTP_201_CREATED)


# --------------- Customer Management ---------------


class AdminCustomerViewSet(viewsets.ModelViewSet):
    """GET/POST /customers/, GET/PUT/PATCH/DELETE /customers/{id}/, PUT /customers/{id}/role/, POST/DELETE /customers/{id}/block/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminCustomerFilter
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    ordering_fields = ["created_at", "email", "first_name", "last_name", "phone", "is_active", "user_type__type"]
    ordering = ["-created_at"]

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

    def get_queryset(self):
        cust_label = ROLE_SLUG_TO_DISPLAY[UserRole.CUSTOMER.value]
        return User.objects.filter(user_type__type=cust_label).select_related("user_type").order_by("-created_at")

    def get_serializer_class(self):
        from .serializers import CustomerListSerializer
        if self.action in ("create", "update", "partial_update"):
            return CustomerCreateUpdateSerializer
        return CustomerListSerializer

    def create(self, request, *args, **kwargs):
        ser = CustomerCreateUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        raw_pw = data.get("password")
        if raw_pw and str(raw_pw).strip():
            password = str(raw_pw).strip()
            password_was_generated = False
        else:
            password = get_random_string(12)
            password_was_generated = True
        try:
            user = User.objects.create_user(
                username=data["email"],
                email=data["email"],
                password=password,
                first_name=data.get("first_name") or "",
                last_name=data.get("last_name") or "",
                phone=data.get("phone"),
                role=UserRole.CUSTOMER,
            )
        except IntegrityError:
            return _api_response(
                success=False,
                message="A user with this email already exists.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        out = {"id": str(user.pk), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or ""}
        if password_was_generated:
            out["temporary_password"] = password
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
        update_fields = ["email", "username", "first_name", "last_name", "phone"]
        if data.get("password"):
            update_fields.append("password_hash")
        try:
            user.save(update_fields=update_fields)
        except IntegrityError:
            return _api_response(
                success=False,
                message="A user with this email already exists.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        out = {"id": str(user.pk), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or ""}
        return _api_response(success=True, data=out, message="Customer updated.")

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        user.delete()
        return _api_response(success=True, message="Customer deleted.", status_code=status.HTTP_200_OK)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        booking_qs = Booking.objects.filter(user=instance).select_related("room", "room__room_type").order_by("-check_in")
        booking_count = booking_qs.count()
        bookings = booking_qs[:50]
        ut = instance.user_type
        data = {
            "id": str(instance.pk),
            "email": instance.email,
            "username": instance.username,
            "first_name": instance.first_name,
            "last_name": instance.last_name,
            "phone": instance.phone or "",
            "role": instance.role,
            "user_type_id": instance.user_type_id,
            "user_type": {"id": ut.id, "type": ut.type} if ut else None,
            "is_active": instance.is_active,
            "is_verified": getattr(instance, "is_verified", False),
            "date_joined": instance.date_joined,
            "booking_count": booking_count,
            "booking_history": [AdminReservationReadSerializer(b).data for b in bookings],
            "reservation_history": [AdminReservationReadSerializer(b).data for b in bookings],
        }
        return _api_response(success=True, data=data)

    @action(detail=True, methods=["put"], url_path="role", permission_classes=[IsAuthenticated, IsSuperAdmin])
    def update_role(self, request, id=None):
        user = self.get_object()
        ser = CustomerRoleUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user.set_role(ser.validated_data["role"])
        user.save(update_fields=["user_type_id"])
        data = {"id": str(user.pk), "email": user.email, "username": user.username, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or "", "role": user.role, "is_active": user.is_active, "is_verified": getattr(user, "is_verified", False), "date_joined": user.date_joined}
        return _api_response(success=True, data=data, message="Role updated.")

    @action(detail=True, methods=["post", "delete"], url_path="block")
    def block_toggle(self, request, id=None):
        user = self.get_object()
        if request.method == "DELETE":
            user.is_active = True
            user.save(update_fields=["is_active"])
            message = "Account unblocked."
        else:
            user.is_active = False
            user.save(update_fields=["is_active"])
            message = "Account blocked."
        data = {"id": str(user.pk), "email": user.email, "role": user.role, "is_active": user.is_active}
        return _api_response(success=True, data=data, message=message)

    @action(detail=False, methods=["get"], url_path="role-counts")
    def role_counts(self, request):
        """GET /customers/role-counts/ - counts per role for Roles tab."""
        qs = User.objects.values("user_type__type").annotate(count=Count("id"))
        out = {}
        for row in qs:
            label = row["user_type__type"]
            slug = DISPLAY_TO_ROLE_SLUG.get(label, label or "")
            out[slug] = row["count"]
        for r in [UserRole.CUSTOMER, UserRole.RECEPTIONIST, UserRole.MANAGER, UserRole.MAINTENANCE, UserRole.SUPER_ADMIN]:
            out.setdefault(r.value, 0)
        return _api_response(success=True, data=out)


# --------------- Admin Employees (staff) ---------------

STAFF_ROLES = [
    UserRole.SUPER_ADMIN,
    UserRole.MANAGER,
    UserRole.RECEPTIONIST,
    UserRole.MAINTENANCE,
    UserRole.STAFF,
    UserRole.HOUSEKEEPING,
]


class AdminEmployeeViewSet(viewsets.ModelViewSet):
    """GET/POST /employees/, GET/PUT/PATCH/DELETE /employees/{id}/."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminEmployeeFilter
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    ordering_fields = ["created_at", "email", "first_name", "last_name", "phone", "is_active", "user_type__type"]
    ordering = ["-created_at"]

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

    def get_queryset(self):
        labels = [ROLE_SLUG_TO_DISPLAY[r.value] for r in STAFF_ROLES]
        return User.objects.filter(user_type__type__in=labels).select_related("user_type").order_by("-created_at")

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return EmployeeCreateUpdateSerializer
        return EmployeeListSerializer

    def create(self, request, *args, **kwargs):
        ser = EmployeeCreateUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        raw_pw = data.get("password")
        if raw_pw and str(raw_pw).strip():
            password = str(raw_pw).strip()
            password_was_generated = False
        else:
            password = get_random_string(12)
            password_was_generated = True
        try:
            user = User.objects.create_user(
                username=data["email"],
                email=data["email"],
                password=password,
                first_name=data.get("first_name") or "",
                last_name=data.get("last_name") or "",
                phone=data.get("phone"),
                role=data["role"],
            )
        except IntegrityError:
            return _api_response(
                success=False,
                message="A user with this email already exists.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        out = {"id": str(user.pk), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or "", "role": user.role}
        if password_was_generated:
            out["temporary_password"] = password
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
            user.set_role(data["role"])
        if data.get("password"):
            user.set_password(data["password"])
        update_fields = ["email", "username", "first_name", "last_name", "phone"]
        if "role" in data:
            update_fields.append("user_type_id")
        if data.get("password"):
            update_fields.append("password_hash")
        try:
            user.save(update_fields=update_fields)
        except IntegrityError:
            return _api_response(
                success=False,
                message="A user with this email already exists.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        out = {"id": str(user.pk), "email": user.email, "first_name": user.first_name, "last_name": user.last_name, "phone": user.phone or "", "role": user.role}
        return _api_response(success=True, data=out, message="Employee updated.")

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        user.delete()
        return _api_response(success=True, message="Employee removed.", status_code=status.HTTP_200_OK)

    @action(detail=True, methods=["post", "delete"], url_path="block")
    def block_toggle(self, request, id=None):
        user = self.get_object()
        if request.method == "DELETE":
            user.is_active = True
            user.save(update_fields=["is_active"])
            message = "Account unblocked."
        else:
            user.is_active = False
            user.save(update_fields=["is_active"])
            message = "Account blocked."
        data = {"id": str(user.pk), "email": user.email, "role": user.role, "is_active": user.is_active}
        return _api_response(success=True, data=data, message=message)


SYSTEM_USER_TYPE_KEYS = {r.value for r in UserRole}


class AdminRoomTypeViewSet(viewsets.ModelViewSet):
    """GET/POST/PUT/PATCH/DELETE /room-types/ — writes restricted to super_admin."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    queryset = RoomType.objects.all().order_by("sort_order", "type")
    serializer_class = RoomTypeAdminSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminRoomTypeFilter
    search_fields = ["type", "description"]
    ordering_fields = ["type", "default_price_usd", "sort_order", "default_floor_number"]
    ordering = ["sort_order", "type"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy", "apply_price_to_rooms"):
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

    @action(detail=True, methods=["post"], url_path="apply-price-to-rooms")
    def apply_price_to_rooms(self, request, id=None):
        instance = self.get_object()
        price_raw = request.data.get("price")
        if instance.default_price_usd is None:
            if price_raw not in (None, ""):
                from decimal import Decimal, InvalidOperation

                try:
                    instance.default_price_usd = Decimal(str(price_raw).strip())
                    instance.save(update_fields=["default_price_usd"])
                except (InvalidOperation, TypeError):
                    return _api_response(
                        success=False,
                        message="Invalid price value.",
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
            else:
                return _api_response(
                    success=False,
                    message="Set a default price on this room type first.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
        count = Room.objects.filter(room_type=instance).update(
            websites_price_per_night=instance.default_price_usd
        )
        _invalidate_room_inventory_cache("room_type_price")
        return _api_response(
            success=True,
            data={"updated_count": count},
            message=f"Updated nightly price on {count} room(s).",
        )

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        _invalidate_room_inventory_cache("room_type_create")
        return _api_response(success=True, data=ser.data, message="Room type created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        _invalidate_room_inventory_cache("room_type_update")
        return _api_response(success=True, data=ser.data, message="Room type updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        room_count = instance.rooms.count()
        if room_count:
            listed_room_count = instance.rooms.filter(is_available=True).count()
            return _api_response(
                success=False,
                data={"room_count": room_count, "listed_room_count": listed_room_count},
                message="Room type is still assigned to rooms.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        _invalidate_room_inventory_cache("room_type_delete")
        return _api_response(success=True, data=None, message="Room type deleted.", status_code=status.HTTP_200_OK)


class AdminAmenityViewSet(viewsets.ModelViewSet):
    """CRUD for amenity catalog (super_admin writes)."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    queryset = Amenity.objects.all().order_by("sort_order", "name")
    serializer_class = AmenityAdminSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminAmenityFilter
    search_fields = ["name", "code", "description"]
    ordering_fields = ["name", "code", "sort_order", "is_active"]
    ordering = ["sort_order", "name"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        _invalidate_amenity_catalog_cache()
        return _api_response(success=True, data=ser.data, message="Amenity created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        _invalidate_amenity_catalog_cache()
        return _api_response(success=True, data=ser.data, message="Amenity updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        from django.db import connection

        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT COUNT(*) FROM room_amenity WHERE amenity_id = %s",
                    [instance.pk],
                )
                count = int(cursor.fetchone()[0])
        except Exception:
            count = 0
        if count > 0:
            return _api_response(
                success=False,
                message=f"Amenity is assigned to {count} room(s). Deactivate it instead.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        _invalidate_amenity_catalog_cache()
        return _api_response(success=True, data=None, message="Amenity deleted.", status_code=status.HTTP_200_OK)


class AdminBuildingViewSet(viewsets.ModelViewSet):
    """CRUD for property buildings."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    queryset = Building.objects.all().order_by("building_name")
    serializer_class = BuildingAdminSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminBuildingFilter
    search_fields = ["building_name", "building_number", "address"]
    ordering_fields = ["building_name", "building_number"]
    ordering = ["building_name"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        return _api_response(success=True, data=ser.data, message="Building created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        return _api_response(success=True, data=ser.data, message="Building updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.rooms.exists():
            return _api_response(
                success=False,
                message="Building is still assigned to rooms.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        return _api_response(success=True, data=None, message="Building deleted.", status_code=status.HTTP_200_OK)


class AdminFloorViewSet(viewsets.ModelViewSet):
    """CRUD for floors within buildings."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    queryset = Floor.objects.select_related("building").all()
    serializer_class = FloorAdminSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_class = AdminFloorFilter
    search_fields = ["label", "building__building_name"]
    ordering_fields = ["floor_number", "sort_order", "label"]
    ordering = ["building_id", "sort_order", "floor_number"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        return _api_response(success=True, data=ser.data, message="Floor created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        return _api_response(success=True, data=ser.data, message="Floor updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if Room.objects.filter(building_id=instance.building_id, floor_number=instance.floor_number).exists():
            return _api_response(
                success=False,
                message="Floor is still used by rooms.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        return _api_response(success=True, data=None, message="Floor deleted.", status_code=status.HTTP_200_OK)


class AdminRoomPlatformViewSet(viewsets.ModelViewSet):
    """Full CRUD for room × platform pricing rows."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    serializer_class = AdminRoomPlatformSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = AdminRoomPlatformFilter
    ordering_fields = ["platform_price_usd", "id"]
    ordering = ["-id"]

    def get_queryset(self):
        return RoomPlatform.objects.select_related("room", "platform").all()

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save()
        _invalidate_room_inventory_cache("room_platform_create")
        return _api_response(
            success=True,
            data=AdminRoomPlatformSerializer(obj).data,
            message="Platform rate created.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        obj = ser.save()
        _invalidate_room_inventory_cache("room_platform_update")
        return _api_response(success=True, data=AdminRoomPlatformSerializer(obj).data, message="Platform rate updated.")

    def destroy(self, request, *args, **kwargs):
        self.get_object().delete()
        _invalidate_room_inventory_cache("room_platform_delete")
        return _api_response(success=True, data=None, message="Platform rate deleted.", status_code=status.HTTP_200_OK)


class AdminUserTypeViewSet(viewsets.ModelViewSet):
    """GET/POST/PUT/PATCH/DELETE /user-types/ — writes restricted to super_admin."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    queryset = UserType.objects.all().order_by("type")
    serializer_class = UserTypeAdminSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        return _api_response(success=True, data=ser.data, message="User type created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        incoming = (request.data.get("type") or "").strip().lower()
        if instance.type in SYSTEM_USER_TYPE_KEYS and incoming and incoming.replace(" ", "_") != instance.type:
            return _api_response(
                success=False,
                data=None,
                message="Cannot rename a system user type.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        return _api_response(success=True, data=ser.data, message="User type updated.")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.type in SYSTEM_USER_TYPE_KEYS:
            return _api_response(
                success=False,
                data=None,
                message="Cannot delete a system user type.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if instance.users.exists():
            return _api_response(
                success=False,
                data=None,
                message="User type is still assigned to users.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        return _api_response(success=True, data=None, message="User type deleted.", status_code=status.HTTP_200_OK)


class AdminOtaRoomMappingViewSet(viewsets.ModelViewSet):
    """GET/POST/PATCH/DELETE ``/ota-room-mappings/`` — map Booking.com unit-type text to a ``Room``."""

    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    pagination_class = AdminPagination
    serializer_class = AdminOtaRoomMappingSerializer
    lookup_field = "pk"
    lookup_url_kwarg = "id"

    def get_queryset(self):
        qs = OtaRoomMapping.objects.select_related("platform", "room").order_by("-priority", "-id")
        pid = self.request.query_params.get("platform_id")
        if pid and str(pid).isdigit():
            qs = qs.filter(platform_id=int(pid))
        return qs

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAuthenticated(), IsSuperAdmin()]
        return [IsAuthenticated(), IsAdminDashboardUser()]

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
        return _api_response(success=True, data=self.get_serializer(self.get_object()).data)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        if not ser.is_valid():
            return _api_response(
                success=False,
                data=ser.errors,
                message="Validation failed.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        ser.save()
        return _api_response(success=True, data=ser.data, message="Mapping created.", status_code=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        ser = self.get_serializer(self.get_object(), data=request.data, partial=partial)
        if not ser.is_valid():
            return _api_response(
                success=False,
                data=ser.errors,
                message="Validation failed.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        ser.save()
        return _api_response(success=True, data=ser.data, message="Mapping updated.")

    def destroy(self, request, *args, **kwargs):
        self.get_object().delete()
        return _api_response(success=True, data=None, message="Mapping deleted.", status_code=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="booking-platform")
    def booking_platform(self, request):
        """Return the ``Platform`` row used for Booking.com imports (creates it if missing)."""
        p = get_or_create_booking_platform()
        return _api_response(success=True, data={"id": p.id, "name": p.name})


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
            canceled=False,
            check_in__gte=start,
            check_in__lte=end,
        ).filter(actually_paid__gte=F("total_payment"))
        if room_type_id:
            qs = qs.filter(room__room_type_id=room_type_id)
        total_revenue = qs.aggregate(total=Sum("total_payment"))["total"] or Decimal("0.00")
        booking_count = qs.count()
        from django.db.models.functions import TruncMonth
        by_month_qs = qs.annotate(month=TruncMonth("check_in")).values("month").annotate(
            revenue=Sum("total_payment"),
            count=Count("id"),
        ).order_by("month")
        by_month = [{"month": str(m["month"]), "revenue": m["revenue"], "count": m["count"]} for m in by_month_qs]
        data = {
            "start_date": str(start),
            "end_date": str(end),
            "total_revenue": total_revenue,
            "booking_count": booking_count,
            "reservation_count": booking_count,
            "by_month": by_month,
        }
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
        booked = Booking.objects.filter(canceled=False).filter(
            check_in__lt=end + timedelta(days=1),
            check_out__gt=start,
        )
        rn = 0
        for b in booked.only("check_in", "check_out"):
            in_s = max(b.check_in, start)
            out_e = min(b.check_out, end + timedelta(days=1))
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
            for b in b_rt.only("check_in", "check_out"):
                in_s = max(b.check_in, start)
                out_e = min(b.check_out, end + timedelta(days=1))
                if out_e > in_s:
                    rn_b += (out_e - in_s).days
            by_room_type.append({
                "room_type_id": rt.id,
                "room_type_code": rt.type,
                "room_type_name": rt.type,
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
        first_booking_dates = (
            Booking.objects.filter(canceled=False)
            .exclude(user_id__isnull=True)
            .values("user_id")
            .annotate(first_created=Min("confirmation_date"))
        )
        new_ids = {x["user_id"] for x in first_booking_dates if x["first_created"] and x["first_created"].date() >= last30}
        all_customer_ids = set(
            Booking.objects.filter(canceled=False)
            .exclude(user_id__isnull=True)
            .values_list("user_id", flat=True)
            .distinct()
        )
        returning_ids = all_customer_ids - new_ids
        top = (
            User.objects.filter(reservations__confirmed=True, reservations__canceled=False)
            .annotate(
                booking_count=Count("reservations", distinct=True),
                total_spent=Sum("reservations__total_payment"),
                last_booking=Max("reservations__check_in"),
            )
            .order_by("-total_spent")[:20]
        )
        top_list = [
            {
                "user_id": str(u.pk),
                "email": u.email or "",
                "booking_count": getattr(u, "booking_count", 0),
                "total_spent": str(getattr(u, "total_spent", 0) or 0),
                "last_booking_date": str(getattr(u, "last_booking", "") or ""),
            }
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
        if report_type in ("bookings", "reservations"):
            qs = (
                Booking.objects.filter(
                    Q(confirmation_date__date__gte=start, confirmation_date__date__lte=end)
                    | Q(holding_date__date__gte=start, holding_date__date__lte=end)
                    | Q(check_in__gte=start, check_in__lte=end)
                )
                .distinct()
                .select_related("room", "room__room_type", "user")[:10000]
            )
            if fmt == "csv":
                return _export_bookings_csv(qs, columns=columns if columns else None)
            if fmt == "excel":
                return _export_bookings_excel(qs, columns=columns if columns else None)
            if fmt == "pdf":
                return _export_bookings_pdf(qs, columns=columns if columns else None)
        if report_type == "transactions":
            from apps.payments.models import TransactionLog

            tqs = TransactionLog.objects.select_related("transaction_type", "transaction_source").order_by("-creation_date")
            tqs = tqs.filter(creation_date__date__gte=start, creation_date__date__lte=end)[:10000]
            if fmt == "csv":
                return _export_transactions_csv(tqs)
            if fmt == "excel":
                return _export_transactions_excel(tqs)
            if fmt == "pdf":
                return _export_transactions_pdf(tqs)
        if report_type == "revenue":
            rev_qs = (
                Booking.objects.filter(
                    canceled=False,
                    check_in__gte=start,
                    check_in__lte=end,
                )
                .filter(actually_paid__gte=F("total_payment"))
                .select_related("room", "room__room_type", "user")[:10000]
            )
            if fmt == "csv":
                return _export_revenue_bookings_csv(rev_qs, columns=columns if columns else None)
            if fmt == "excel":
                return _export_revenue_bookings_excel(rev_qs, columns=columns if columns else None)
            if fmt == "pdf":
                return _export_revenue_bookings_pdf(rev_qs, columns=columns if columns else None)
        if report_type == "occupancy":
            if fmt == "csv":
                return _export_occupancy_csv(start, end, columns=columns if columns else None)
            if fmt == "excel":
                return _export_occupancy_excel(start, end, columns=columns if columns else None)
            if fmt == "pdf":
                return _export_occupancy_pdf(start, end, columns=columns if columns else None)
        if report_type == "customers":
            if fmt == "csv":
                return _export_customers_csv(columns=columns if columns else None)
            if fmt == "excel":
                return _export_customers_excel(columns=columns if columns else None)
            if fmt == "pdf":
                return _export_customers_pdf(columns=columns if columns else None)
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
# Implementation: apps.admin.system_health (safe cache + DB logs, no 500s from health checks)


class AdminSystemHealthViewSet(viewsets.ViewSet):
    """GET /system-health/, /system-health/logs/, /system-health/metrics/, /system-health/alerts/; POST acknowledge, resolve."""
    permission_classes = [IsAuthenticated, IsAdminDashboardUser]
    throttle_classes = [SystemHealthUserThrottle]

    def list(self, request):
        try:
            data = sys_health.build_system_health_payload()
            return _api_response(success=True, data=data)
        except Exception as e:
            logger.exception("AdminSystemHealthViewSet.list failed: %s", e)
            return _api_response(success=True, data=sys_health.build_system_health_payload())

    @action(detail=False, methods=["get"], url_path="logs")
    def logs(self, request):
        try:
            severity = request.query_params.get("severity")
            module = request.query_params.get("module")
            search = (request.query_params.get("search") or "").strip().lower()
            date_from = request.query_params.get("date_from") or request.query_params.get("start")
            date_to = request.query_params.get("date_to") or request.query_params.get("end")
            try:
                page = max(1, int(request.query_params.get("page", 1)))
            except (TypeError, ValueError):
                page = 1
            try:
                page_size = min(100, max(1, int(request.query_params.get("page_size", 20))))
            except (TypeError, ValueError):
                page_size = 20
            results, total = sys_health.fetch_logs_combined(
                severity=severity,
                module=module,
                search=search or None,
                date_from=date_from,
                date_to=date_to,
                page=page,
                page_size=page_size,
            )
            start = (page - 1) * page_size
            return _api_response(
                success=True,
                data={
                    "results": results,
                    "count": total,
                    "page": page,
                    "page_size": page_size,
                    "next": start + page_size < total,
                    "previous": page > 1,
                },
            )
        except Exception as e:
            logger.exception("AdminSystemHealthViewSet.logs failed: %s", e)
            return _api_response(
                success=True,
                data={
                    "results": [],
                    "count": 0,
                    "page": 1,
                    "page_size": 20,
                    "next": False,
                    "previous": False,
                },
            )

    @action(detail=False, methods=["get"], url_path="metrics")
    def metrics(self, request):
        try:
            now = timezone.now()
            payload = sys_health.build_system_health_payload()
            db_ms = (payload.get("database") or {}).get("latency_ms") or 5
            cache_ok = (payload.get("redis") or {}).get("online", False)
            cache_hit = 88 if cache_ok else 0
            response_times = [
                {"time": (now - timedelta(hours=i)).isoformat(), "value_ms": int(db_ms) + (i % 25)} for i in range(24, 0, -1)
            ]
            requests_per_min = [
                {"time": (now - timedelta(hours=i)).isoformat(), "value": 10 + (i % 50)} for i in range(24, 0, -1)
            ]
            error_rates = [
                {"date": (now - timedelta(days=i)).strftime("%Y-%m-%d"), "value_percent": 0.1 + (i % 3) * 0.1}
                for i in range(6, -1, -1)
            ]
            return _api_response(
                success=True,
                data={
                    "response_time_24h": response_times,
                    "requests_per_minute_24h": requests_per_min,
                    "error_rate_7d": error_rates,
                    "database_avg_query_ms": int(db_ms),
                    "cache_hit_rate_percent": cache_hit,
                    "api_avg_response_ms": int(db_ms) + 12,
                    "error_rate_per_min": 0.2,
                    "is_placeholder": True,
                },
            )
        except Exception as e:
            logger.exception("AdminSystemHealthViewSet.metrics failed: %s", e)
            now = timezone.now()
            return _api_response(
                success=True,
                data={
                    "response_time_24h": [],
                    "requests_per_minute_24h": [],
                    "error_rate_7d": [],
                    "database_avg_query_ms": 0,
                    "cache_hit_rate_percent": 0,
                    "api_avg_response_ms": 0,
                    "error_rate_per_min": 0,
                    "is_placeholder": True,
                },
            )

    @action(detail=False, methods=["get"], url_path="alerts")
    def alerts_list(self, request):
        try:
            status_payload = sys_health.build_system_health_payload()
            cached = sys_health.get_alerts_from_cache()
            db_alerts = sys_health.alerts_from_db_models()
            alerts = sys_health.merge_system_health_alerts(status_payload, cached, db_alerts)
            return _api_response(success=True, data={"results": alerts, "count": len(alerts)})
        except Exception as e:
            logger.exception("AdminSystemHealthViewSet.alerts_list failed: %s", e)
            return _api_response(success=True, data={"results": [], "count": 0})

    @action(detail=False, methods=["post"], url_path="alerts/acknowledge")
    def acknowledge_alert(self, request):
        alert_id = (request.data or {}).get("alert_id") or (request.data or {}).get("id")
        if not alert_id:
            return _api_response(success=False, data=None, message="alert_id required.", status_code=status.HTTP_400_BAD_REQUEST)
        if str(alert_id).startswith("syshealth-"):
            # Derived alerts are not stored server-side; allow client to dismiss without 404/400.
            return _api_response(
                success=True,
                data={"acknowledged": True, "derived": True, "id": str(alert_id)},
                message="Dismissed; alert may reappear until the underlying issue is fixed.",
            )
        try:
            alert_obj = SystemAlert.objects.filter(id=uuid.UUID(str(alert_id))).first()
            if alert_obj:
                alert_obj.acknowledged = True
                alert_obj.acknowledged_at = timezone.now()
                alert_obj.save(update_fields=["acknowledged", "acknowledged_at", "updated_at"])
                return _api_response(
                    success=True,
                    data={
                        "id": str(alert_obj.id),
                        "acknowledged": True,
                        "acknowledged_at": alert_obj.acknowledged_at.isoformat(),
                    },
                )
        except (ValueError, TypeError):
            pass
        alerts = sys_health.get_alerts_from_cache()
        for a in alerts:
            if str(a.get("id")) == str(alert_id):
                a["acknowledged"] = True
                a["acknowledged_at"] = timezone.now().isoformat()
                a["acknowledged_by"] = str(request.user.pk)
                sys_health.set_alerts_cache(alerts)
                return _api_response(success=True, data=a)
        return _api_response(
            success=True,
            data={"acknowledged": True, "missing": True, "id": str(alert_id)},
            message="Dismissed (alert was not on server).",
        )

    @action(detail=False, methods=["post"], url_path="alerts/resolve")
    def resolve_alert(self, request):
        alert_id = (request.data or {}).get("alert_id") or (request.data or {}).get("id")
        if not alert_id:
            return _api_response(success=False, data=None, message="alert_id required.", status_code=status.HTTP_400_BAD_REQUEST)
        if str(alert_id).startswith("syshealth-"):
            return _api_response(
                success=True,
                data={"resolved": True, "derived": True, "id": str(alert_id)},
                message="Dismissed; alert may reappear until the underlying issue is fixed.",
            )
        try:
            alert_obj = SystemAlert.objects.filter(id=uuid.UUID(str(alert_id))).first()
            if alert_obj:
                alert_obj.resolved = True
                alert_obj.resolved_at = timezone.now()
                alert_obj.save(update_fields=["resolved", "resolved_at", "updated_at"])
                return _api_response(success=True, data={"resolved": True, "id": str(alert_obj.id)})
        except (ValueError, TypeError):
            pass
        alerts = sys_health.get_alerts_from_cache()
        new_alerts = [a for a in alerts if str(a.get("id")) != str(alert_id)]
        if len(new_alerts) == len(alerts):
            return _api_response(
                success=True,
                data={"resolved": True, "missing": True, "id": str(alert_id)},
                message="Dismissed (alert was not on server).",
            )
        sys_health.set_alerts_cache(new_alerts)
        return _api_response(success=True, data={"resolved": True})

    @action(detail=False, methods=["get"], url_path="logs/export")
    def export_logs(self, request):
        severity = request.query_params.get("severity")
        module = request.query_params.get("module")
        search = (request.query_params.get("search") or "").strip().lower() or None
        date_from = request.query_params.get("date_from") or request.query_params.get("start")
        date_to = request.query_params.get("date_to") or request.query_params.get("end")
        rows, _total = sys_health.fetch_logs_combined(
            severity=severity,
            module=module,
            search=search,
            date_from=date_from,
            date_to=date_to,
            page=1,
            page_size=2000,
        )
        if severity:
            rows = [l for l in rows if (l.get("severity") or "").lower() == severity.lower()]
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["id", "timestamp", "severity", "module", "message", "user_id", "action_taken"])
        for l in rows[:1000]:
            writer.writerow(
                [
                    l.get("id"),
                    l.get("timestamp"),
                    l.get("severity"),
                    l.get("module"),
                    l.get("message"),
                    l.get("user_id"),
                    l.get("action_taken"),
                ]
            )
        resp = HttpResponse(buffer.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="system_health_logs.csv"'
        return resp

    @action(detail=False, methods=["post"], url_path="logs/clear")
    def clear_logs(self, request):
        try:
            from apps.admin.models import SystemHealthLog

            SystemHealthLog.objects.all().delete()
        except Exception:
            pass
        sys_health.set_logs_cache([])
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


class AdminCommunicationsViewSet(viewsets.GenericViewSet):
    """
    Super-admin only: broadcast product / maintenance email to customers who opted in
    (`User.product_announcement_opt_in`, customer role only).
    POST /api/admin/communications/product-announcement/
    """

    queryset = User.objects.none()
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    @action(detail=False, methods=["post"], url_path="product-announcement")
    def product_announcement(self, request):
        ser = ProductAnnouncementBroadcastSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            from apps.emails.tasks import broadcast_product_announcement

            broadcast_product_announcement.delay(
                ser.validated_data["subject"],
                ser.validated_data["message"],
                ser.validated_data.get("headline") or "",
            )
        except Exception as exc:
            logger.exception("product_announcement_queue_failed: %s", exc)
            return _api_response(
                success=False,
                data=None,
                message="Could not queue broadcast. Ensure Celery is running.",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return _api_response(
            success=True,
            data={"queued": True},
            message="Broadcast queued to opted-in customers. Check Celery worker logs.",
            status_code=status.HTTP_202_ACCEPTED,
        )
