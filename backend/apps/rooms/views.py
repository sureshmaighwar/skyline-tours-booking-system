"""
Rooms app API - RoomViewSet (CRUD + availability, featured), RoomTypeViewSet, AmenityViewSet.
"""
from datetime import timedelta
from django.db.models import Q, Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.core.cache import cache
from rest_framework import mixins, viewsets, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework.exceptions import NotFound
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from apps.bookings.models import Reservation, Platform, RoomPlatform

from .models import Room, RoomType, RoomStatus, RoomImage
from .serializers import (
    RoomSerializer,
    RoomImageSerializer,
    RoomListSerializer,
    RoomDetailSerializer,
    RoomCreateUpdateSerializer,
    RoomAvailabilityQuerySerializer,
    RoomAvailabilityUpdateSerializer,
    RoomTypeSerializer,
    RoomPublicReviewSerializer,
    PlatformSerializer,
    RoomPlatformSerializer,
    room_platform_amenity_catalog,
)
from .filters import RoomFilter
from apps.core.permissions import RoleBasedPermission
from .pagination import RoomPagination, RoomCursorPagination, RoomReviewsPagination
from apps.core.authentication import OptionalJWTAuthentication


# Pagination for rooms: 12 per page
ROOMS_PAGE_SIZE = 12
ROOM_TYPES_AMENITIES_CACHE_TTL = 3600  # 1 hour
FEATURED_ROOMS_CACHE_KEY = "rooms:featured:list:v1"
FEATURED_ROOMS_CACHE_TTL = 120  # homepage; invalidated on room CUD


def api_response(success=True, data=None, message=None, status_code=200):
    """Standardized JSON: {success, data, message}."""
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


def _room_platform_prefetch() -> Prefetch:
    """All platform links for the room; amenities OR flags across rows; description prefers is_active."""
    qs = RoomPlatform.objects.only(
        "id",
        "room_id",
        "is_active",
        "description",
        "wifi",
        "air_conditioning",
        "heating",
        "parking",
        "tv",
        "mini_bar",
        "safe",
        "balcony",
        "hair_dryer",
        "kitchen",
    )
    return Prefetch("room_platforms", queryset=qs)


def _normalize_room_write_payload(data):
    """Accept room_type_id / room_status_id / building_id (curl examples) as FK keys."""
    if not hasattr(data, "copy"):
        return data
    out = data.copy()
    if "room_type_id" in out and "room_type" not in out:
        out["room_type"] = out.pop("room_type_id")
    if "room_status_id" in out and "room_status" not in out:
        out["room_status"] = out.pop("room_status_id")
    if "building_id" in out and "building" not in out:
        out["building"] = out.pop("building_id")
    return out


@api_view(["POST"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([IsAdminUser])
def create_room(request):
    """Admin-only: POST /api/rooms/create/ (same fields as RoomSerializer / model)."""
    payload = _normalize_room_write_payload(request.data)
    serializer = RoomSerializer(data=payload)
    if serializer.is_valid():
        room = serializer.save()
        return Response(
            {
                "success": True,
                "data": RoomSerializer(
                    Room.objects.select_related(
                        "room_type", "room_status", "building"
                    )
                    .prefetch_related("images")
                    .get(pk=room.pk)
                ).data,
                "message": "Room created successfully",
            },
            status=status.HTTP_201_CREATED,
        )
    return Response(
        {"success": False, "errors": serializer.errors},
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["PUT", "PATCH"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([IsAdminUser])
def update_room(request, pk):
    """Admin-only: PUT/PATCH /api/rooms/<pk>/update/."""
    try:
        room = Room.objects.get(pk=pk)
    except Room.DoesNotExist:
        return Response(
            {"success": False, "error": "Room not found"},
            status=status.HTTP_404_NOT_FOUND,
        )
    payload = _normalize_room_write_payload(request.data)
    partial = request.method == "PATCH"
    serializer = RoomSerializer(room, data=payload, partial=partial)
    if serializer.is_valid():
        room = serializer.save()
        return Response(
            {
                "success": True,
                "data": RoomSerializer(
                    Room.objects.select_related(
                        "room_type", "room_status", "building"
                    )
                    .prefetch_related("images")
                    .get(pk=room.pk)
                ).data,
                "message": "Room updated successfully",
            },
        )
    return Response(
        {"success": False, "errors": serializer.errors},
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["DELETE"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([IsAdminUser])
def delete_room(request, pk):
    """Admin-only: DELETE /api/rooms/<pk>/delete/."""
    try:
        room = Room.objects.get(pk=pk)
    except Room.DoesNotExist:
        return Response(
            {"success": False, "error": "Room not found"},
            status=status.HTTP_404_NOT_FOUND,
        )
    room_number = room.room_number
    room.delete()
    return Response(
        {
            "success": True,
            "message": f"Room {room_number} deleted successfully",
        },
    )


def _room_reviews_paginated_response(request, room):
    """Shared handler for GET .../reviews/ (paginated public reviews)."""
    from apps.bookings.models import Review
    from django.utils import timezone as dj_tz

    today = dj_tz.now().date()
    qs = (
        Review.objects.filter(
            booking__room=room,
            booking__canceled=False,
            booking__confirmed=True,
            booking__check_out__lt=today,
        )
        .select_related("booking", "booking__user")
        .order_by("-created_at")
    )
    paginator = RoomReviewsPagination()
    page = paginator.paginate_queryset(qs, request, view=None)
    if page is not None:
        ser = RoomPublicReviewSerializer(page, many=True)
        return api_response(success=True, data=paginator.get_paginated_response(ser.data).data)
    ser = RoomPublicReviewSerializer(qs, many=True)
    return api_response(
        success=True,
        data={
            "count": qs.count(),
            "next": None,
            "previous": None,
            "results": ser.data,
        },
    )


@api_view(["GET"])
@authentication_classes([OptionalJWTAuthentication, SessionAuthentication])
@permission_classes([AllowAny])
def room_public_reviews(request, room_id):
    """
    Explicit route for room reviews (UUID or numeric pk).
    Ensures /api/rooms/<id>/reviews/ resolves even if router action ordering varies.
    """
    s = str(room_id).strip()
    if not s.isdigit():
        raise NotFound()
    room = get_object_or_404(Room.objects.all(), pk=int(s))
    return _room_reviews_paginated_response(request, room)


class RoomViewSet(viewsets.ModelViewSet):
    """
    List, retrieve, create, update, delete rooms.
    List/retrieve: AllowAny. Mutations: RoleBasedPermission (rooms).
    Filters: room_type, min_price, max_price, status, floor_number, max_occupancy,
    availability_date (or check_in/check_out), amenities.
    """
    authentication_classes = [OptionalJWTAuthentication, SessionAuthentication]
    permission_classes = [AllowAny]
    rbac_resource = "rooms"
    filterset_class = RoomFilter
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["room_number", "room_name"]
    ordering_fields = [
        "websites_price_per_night",
        "room_number",
        "floor_number",
        "capacity",
        "created_at",
    ]
    ordering = ["floor_number", "room_number"]
    lookup_field = "pk"
    lookup_url_kwarg = "pk"
    lookup_value_regex = r"[0-9]+"
    pagination_class = RoomPagination

    def get_object(self):
        qs = self.filter_queryset(self.get_queryset())
        lookup_kwarg = self.lookup_url_kwarg or self.lookup_field
        raw = self.kwargs.get(lookup_kwarg)
        if raw is None:
            raise NotFound()
        s = str(raw).strip()
        if s.isdigit():
            return get_object_or_404(qs, pk=int(s))
        raise NotFound()

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), RoleBasedPermission()]
        return [AllowAny()]

    def get_queryset(self):
        return (
            Room.objects.select_related("room_type", "room_status", "building")
            .prefetch_related("images", _room_platform_prefetch())
            .all()
        )

    def perform_create(self, serializer):
        super().perform_create(serializer)
        cache.delete(FEATURED_ROOMS_CACHE_KEY)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        cache.delete(FEATURED_ROOMS_CACHE_KEY)

    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        cache.delete(FEATURED_ROOMS_CACHE_KEY)

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return RoomCreateUpdateSerializer
        if self.action == "retrieve":
            return RoomDetailSerializer
        return RoomListSerializer

    def paginate_queryset(self, queryset):
        pagination = self.paginator
        if pagination:
            return pagination.paginate_queryset(queryset, self.request, view=self)
        return None

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            paginated_data = self.paginator.get_paginated_response(serializer.data).data
            return api_response(success=True, data=paginated_data, status_code=status.HTTP_200_OK)
        serializer = self.get_serializer(queryset, many=True)
        return api_response(success=True, data=serializer.data, status_code=200)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return api_response(success=True, data=serializer.data, status_code=200)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        room = (
            Room.objects.select_related("room_type", "room_status", "building")
            .prefetch_related("images", _room_platform_prefetch())
            .get(pk=serializer.instance.pk)
        )
        return api_response(
            success=True,
            data=RoomDetailSerializer(room).data,
            message="Room created.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        room = (
            Room.objects.select_related("room_type", "room_status", "building")
            .prefetch_related("images", _room_platform_prefetch())
            .get(pk=instance.pk)
        )
        return api_response(
            success=True,
            data=RoomDetailSerializer(room).data,
            message="Room updated.",
            status_code=200,
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        self.perform_destroy(instance)
        return api_response(success=True, data=None, message="Room deleted.", status_code=200)

    @action(detail=True, methods=["get", "post"], url_path="availability")
    def availability(self, request, pk=None, **kwargs):
        """
        GET: check availability for date range (?availability_date or ?check_in&check_out).
        POST: admin only - update availability (body: { status?, is_available? }).
        """
        room = self.get_object()
        if request.method == "POST":
            if not RoleBasedPermission().has_permission(request, self):
                return api_response(
                    success=False,
                    data=None,
                    message="Permission denied.",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            ser = RoomAvailabilityUpdateSerializer(data=request.data)
            ser.is_valid(raise_exception=True)
            data = ser.validated_data
            update_fields = []
            if "status" in data:
                try:
                    rs = RoomStatus.objects.get(status=data["status"])
                except RoomStatus.DoesNotExist:
                    return api_response(
                        success=False,
                        data=None,
                        message="Invalid room status.",
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
                room.room_status = rs
                update_fields.append("room_status_id")
            if "is_available" in data:
                room.is_available = data["is_available"]
                update_fields.append("is_available")
            if update_fields:
                room.save(update_fields=update_fields)
            return api_response(
                success=True,
                data=RoomDetailSerializer(
                    Room.objects.select_related(
                        "room_type", "room_status", "building"
                    )
                    .prefetch_related("images", _room_platform_prefetch())
                    .get(pk=room.pk)
                ).data,
                message="Availability updated.",
                status_code=200,
            )
        # GET
        ser = RoomAvailabilityQuerySerializer(data=request.query_params)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        if data.get("availability_date"):
            d = data["availability_date"]
            check_in = d
            check_out = d + timedelta(days=1)
        else:
            check_in = data["check_in"]
            check_out = data["check_out"]
        available = room.is_available_for(check_in, check_out)
        if available:
            from apps.bookings.models import BookingHold

            now = timezone.now()
            try:
                has_active_hold = BookingHold.objects.filter(
                    room=room,
                    is_active=True,
                    expires_at__gt=now,
                ).exists()
                if has_active_hold:
                    available = False
            except Exception:
                # Missing migration / table in some dev DBs — ignore holds check
                pass
        return api_response(
            success=True,
            data={
                "available": available,
                "check_in": str(check_in),
                "check_out": str(check_out),
            },
            status_code=200,
        )

    @action(detail=False, methods=["get"], url_path="availability-check")
    def availability_check(self, request):
        """
        GET ?check_in=...&check_out=... (required)
        Returns list of room UUIDs available in the range (excludes overlapping bookings).
        """
        ser = RoomAvailabilityQuerySerializer(data=request.query_params)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        if data.get("availability_date"):
            d = data["availability_date"]
            check_in = d
            check_out = d + timedelta(days=1)
        else:
            check_in = data["check_in"]
            check_out = data["check_out"]
        qs = self.get_queryset().filter(is_available=True).filter(
            Q(room_status__isnull=True) | Q(room_status__status="available")
        )
        booked_ids = Reservation.objects.exclude(
            canceled=True,
        ).filter(
            check_in__lt=check_out,
            check_out__gt=check_in,
        ).values_list("room_id", flat=True).distinct()
        qs = qs.exclude(id__in=booked_ids)
        room_ids = list(qs.values_list("pk", flat=True))
        return api_response(
            success=True,
            data={
                "check_in": str(check_in),
                "check_out": str(check_out),
                "available_room_ids": [str(i) for i in room_ids],
            },
            status_code=200,
        )

    @action(detail=False, methods=["get"], url_path="featured")
    def featured(self, request):
        """
        GET /api/rooms/featured/ - featured rooms for homepage (available, limited, ordered).
        Cached briefly so a slow DB/serializer path does not stall every homepage load.
        """
        cached = cache.get(FEATURED_ROOMS_CACHE_KEY)
        if cached is not None:
            return api_response(success=True, data=cached, status_code=200)
        qs = (
            self.get_queryset()
            .filter(is_available=True)
            .filter(Q(room_status__isnull=True) | Q(room_status__status="available"))
            .order_by("websites_price_per_night", "floor_number", "room_number")[:12]
        )
        serializer = RoomListSerializer(qs, many=True)
        data = serializer.data
        cache.set(FEATURED_ROOMS_CACHE_KEY, data, FEATURED_ROOMS_CACHE_TTL)
        return api_response(success=True, data=data, status_code=200)


class RoomTypeViewSet(viewsets.ReadOnlyModelViewSet):
    """List and retrieve room types. Cached for 1 hour."""
    authentication_classes = [OptionalJWTAuthentication, SessionAuthentication]
    permission_classes = [AllowAny]
    serializer_class = RoomTypeSerializer
    queryset = RoomType.objects.all()

    def list(self, request, *args, **kwargs):
        cache_key = "rooms:roomtypes:list"
        data = cache.get(cache_key)
        if data is None:
            queryset = self.filter_queryset(self.get_queryset())
            serializer = self.get_serializer(queryset, many=True)
            data = serializer.data
            cache.set(cache_key, data, ROOM_TYPES_AMENITIES_CACHE_TTL)
        return api_response(success=True, data=data, status_code=200)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return api_response(success=True, data=serializer.data, status_code=200)


class AmenityViewSet(viewsets.ViewSet):
    """Catalog aligned with `room_platforms` boolean columns (wifi, tv, …) — no legacy `amenity` table."""

    authentication_classes = [OptionalJWTAuthentication, SessionAuthentication]
    permission_classes = [AllowAny]

    def list(self, request, *args, **kwargs):
        cache_key = "rooms:amenities:list:v3"
        data = cache.get(cache_key)
        if data is None:
            data = room_platform_amenity_catalog()
            cache.set(cache_key, data, ROOM_TYPES_AMENITIES_CACHE_TTL)
        return api_response(success=True, data=data, status_code=200)

    def retrieve(self, request, pk=None, *args, **kwargs):
        try:
            want = int(pk)
        except (TypeError, ValueError):
            raise NotFound()
        for row in room_platform_amenity_catalog():
            if row["id"] == want:
                return api_response(success=True, data=row, status_code=200)
        raise NotFound()


class PlatformViewSet(viewsets.ReadOnlyModelViewSet):
    """List platforms (OTA)."""

    authentication_classes = [OptionalJWTAuthentication, SessionAuthentication]
    permission_classes = [AllowAny]
    serializer_class = PlatformSerializer
    queryset = Platform.objects.all().order_by("name")

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)


class RoomImageViewSet(viewsets.ModelViewSet):
    """
    CRUD for room_images. Optional filter: ?room_id=<pk>
    """

    authentication_classes = [OptionalJWTAuthentication, SessionAuthentication]
    permission_classes = [AllowAny]
    serializer_class = RoomImageSerializer
    queryset = RoomImage.objects.select_related("room").all()
    lookup_value_regex = r"[0-9]+"
    rbac_resource = "rooms"

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [AllowAny()]
        return [IsAuthenticated(), RoleBasedPermission()]

    def get_queryset(self):
        qs = super().get_queryset()
        room_id = self.request.query_params.get("room_id")
        if room_id and str(room_id).isdigit():
            return qs.filter(room_id=int(room_id)).order_by("image_order", "id")
        return qs.order_by("room_id", "image_order", "id")

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return api_response(
            success=True,
            data=serializer.data,
            message="Image created.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return api_response(
            success=True, data=serializer.data, message="Image updated.", status_code=200
        )

    def destroy(self, request, *args, **kwargs):
        super().destroy(request, *args, **kwargs)
        return api_response(success=True, data=None, message="Image deleted.", status_code=200)


class RoomPlatformViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    """room_platform junction + price_usd (composite PK — list + create only)."""

    authentication_classes = [OptionalJWTAuthentication, SessionAuthentication]
    serializer_class = RoomPlatformSerializer
    queryset = RoomPlatform.objects.select_related("room", "platform").all()
    rbac_resource = "rooms"
    rbac_action_map = {"create": "update"}

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [AllowAny()]
        return [IsAuthenticated(), RoleBasedPermission()]

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        self.perform_create(ser)
        return api_response(
            success=True,
            data=RoomPlatformSerializer(ser.instance).data,
            message="Room platform pricing created.",
            status_code=status.HTTP_201_CREATED,
        )
