"""
Rooms app API - RoomViewSet (CRUD + availability, featured), RoomTypeViewSet, AmenityViewSet.
"""
from datetime import timedelta
from django.utils import timezone
from django.core.cache import cache
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.filters import SearchFilter, OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from .models import Room, RoomType, Amenity, RoomStatus
from .serializers import (
    RoomListSerializer,
    RoomDetailSerializer,
    RoomCreateUpdateSerializer,
    RoomAvailabilityQuerySerializer,
    RoomAvailabilityUpdateSerializer,
    RoomTypeSerializer,
    AmenitySerializer,
)
from .filters import RoomFilter
from .permissions import IsAdminOrManager
from .pagination import RoomPagination, RoomCursorPagination


# Pagination for rooms: 12 per page
ROOMS_PAGE_SIZE = 12
ROOM_TYPES_AMENITIES_CACHE_TTL = 3600  # 1 hour


def api_response(success=True, data=None, message=None, status_code=200):
    """Standardized JSON: {success, data, message}."""
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


class RoomViewSet(viewsets.ModelViewSet):
    """
    List, retrieve, create, update, delete rooms.
    List/retrieve: AllowAny. Create/update/delete: IsAdminOrManager.
    Filters: room_type, min_price, max_price, status, floor_number, max_occupancy,
    availability_date (or check_in/check_out), amenities.
    """
    permission_classes = [AllowAny]
    filterset_class = RoomFilter
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ["room_number", "description", "bed_type", "bed_size"]
    ordering_fields = [
        "price_per_night", "room_number", "floor_number", "max_occupancy",
        "room_size_sqft", "created_at", "updated_at",
    ]
    ordering = ["floor_number", "room_number"]
    lookup_field = "uuid"
    lookup_url_kwarg = "uuid"
    pagination_class = RoomCursorPagination

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAdminOrManager()]
        return [AllowAny()]

    def get_queryset(self):
        return Room.objects.select_related("room_type").prefetch_related("amenities").all()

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
        room = Room.objects.select_related("room_type").prefetch_related("amenities").get(pk=serializer.instance.pk)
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
        room = Room.objects.select_related("room_type").prefetch_related("amenities").get(pk=instance.pk)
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
    def availability(self, request, uuid=None):
        """
        GET: check availability for date range (?availability_date or ?check_in&check_out).
        POST: admin only - update availability (body: { status?, is_available? }).
        """
        room = self.get_object()
        if request.method == "POST":
            if not IsAdminOrManager().has_permission(request, self):
                return api_response(
                    success=False,
                    data=None,
                    message="Permission denied.",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            ser = RoomAvailabilityUpdateSerializer(data=request.data)
            ser.is_valid(raise_exception=True)
            data = ser.validated_data
            if "status" in data:
                room.status = data["status"]
            if "is_available" in data:
                room.is_available = data["is_available"]
            update_fields = [f for f in ("status", "is_available") if f in data]
            if update_fields:
                update_fields.append("updated_at")
                room.save(update_fields=update_fields)
            return api_response(
                success=True,
                data=RoomDetailSerializer(
                    Room.objects.select_related("room_type").prefetch_related("amenities").get(pk=room.pk)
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
            has_active_hold = BookingHold.objects.filter(
                room=room,
                is_active=True,
                expires_at__gt=now,
            ).exists()
            if has_active_hold:
                available = False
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
        qs = self.get_queryset().filter(status=RoomStatus.AVAILABLE)
        from apps.bookings.models import Booking, BookingStatus
        booked_ids = Booking.objects.exclude(
            booking_status=BookingStatus.CANCELLED,
        ).filter(
            check_in_date__lt=check_out,
            check_out_date__gt=check_in,
        ).values_list("room_id", flat=True).distinct()
        qs = qs.exclude(id__in=booked_ids)
        room_uuids = list(qs.values_list("uuid", flat=True))
        return api_response(
            success=True,
            data={
                "check_in": str(check_in),
                "check_out": str(check_out),
                "available_room_ids": [str(u) for u in room_uuids],
            },
            status_code=200,
        )

    @action(detail=False, methods=["get"], url_path="featured")
    def featured(self, request):
        """
        GET /api/rooms/featured/ - featured rooms for homepage (available, limited, ordered).
        """
        qs = self.get_queryset().filter(status=RoomStatus.AVAILABLE).order_by(
            "price_per_night", "floor_number", "room_number"
        )[:12]
        serializer = RoomListSerializer(qs, many=True)
        return api_response(success=True, data=serializer.data, status_code=200)


class RoomTypeViewSet(viewsets.ReadOnlyModelViewSet):
    """List and retrieve room types. Cached for 1 hour."""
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


class AmenityViewSet(viewsets.ReadOnlyModelViewSet):
    """List and retrieve amenities. Cached for 1 hour."""
    permission_classes = [AllowAny]
    serializer_class = AmenitySerializer
    queryset = Amenity.objects.all()

    def list(self, request, *args, **kwargs):
        cache_key = "rooms:amenities:list"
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
