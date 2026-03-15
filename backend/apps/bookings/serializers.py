"""
DRF serializers for bookings app - list, detail, create, hold, review, cancellation.
"""
from decimal import Decimal
from datetime import timedelta
from rest_framework import serializers
from django.utils import timezone

from .models import Booking, BookingHold, Review, PaymentStatus, BookingStatus
from apps.rooms.models import Room, RoomStatus
from apps.rooms.serializers import RoomListSerializer


# Tax rate (e.g. 0.10 = 10%); configurable via settings
def _tax_rate():
    from django.conf import settings
    return Decimal(str(getattr(settings, "BOOKING_TAX_RATE", "0.10")))


def _calculate_refund_percentage(check_in_date):
    """Refund policy: >7d 100%, 3-7d 50%, 1-3d 25%, <24h 0%."""
    today = timezone.now().date()
    if check_in_date <= today:
        return Decimal("0")
    days_until = (check_in_date - today).days
    if days_until > 7:
        return Decimal("1.00")
    if days_until >= 3:
        return Decimal("0.50")
    if days_until >= 1:
        return Decimal("0.25")
    return Decimal("0")


class BookingListSerializer(serializers.ModelSerializer):
    """List: id (uuid), booking_reference, room (nested), dates, total_price, statuses."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    room = RoomListSerializer(read_only=True)
    payment_status_display = serializers.CharField(source="get_payment_status_display", read_only=True)
    booking_status_display = serializers.CharField(source="get_booking_status_display", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "booking_reference",
            "room",
            "check_in_date",
            "check_out_date",
            "total_price",
            "payment_status",
            "payment_status_display",
            "booking_status",
            "booking_status_display",
            "guest_count",
            "created_at",
        ]


class BookingDetailSerializer(serializers.ModelSerializer):
    """Detail: full booking with nested room; user as id for API."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    room = RoomListSerializer(read_only=True)
    user_id = serializers.SerializerMethodField()
    payment_status_display = serializers.CharField(source="get_payment_status_display", read_only=True)
    booking_status_display = serializers.CharField(source="get_booking_status_display", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "booking_reference",
            "user_id",
            "room",
            "check_in_date",
            "check_out_date",
            "total_price",
            "payment_status",
            "payment_status_display",
            "booking_status",
            "booking_status_display",
            "guest_count",
            "special_requests",
            "external_gateway_ref",
            "created_at",
            "updated_at",
        ]

    def get_user_id(self, obj):
        return str(obj.user.uuid) if obj.user else None


class BookingCreateSerializer(serializers.ModelSerializer):
    """Create booking: room_id (uuid or pk) or room (pk), dates, guest_count. Frontend may send 'room' as id."""
    room_id = serializers.CharField(write_only=True, required=False)
    room = serializers.IntegerField(write_only=True, required=False)
    check_in_date = serializers.DateField()
    check_out_date = serializers.DateField()
    guest_count = serializers.IntegerField(default=1, min_value=1)
    special_requests = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = Booking
        fields = ["room_id", "room", "check_in_date", "check_out_date", "guest_count", "special_requests"]

    def validate(self, attrs):
        room_id = attrs.pop("room_id", None)
        room_pk = attrs.pop("room", None)
        room_value = room_id or room_pk
        if room_value is None:
            raise serializers.ValidationError({"room": "Room is required."})
        room = _resolve_room(room_value)
        attrs["room"] = room
        if attrs["check_out_date"] <= attrs["check_in_date"]:
            raise serializers.ValidationError({"check_out_date": "Must be after check_in_date."})
        today = timezone.now().date()
        if attrs["check_in_date"] < today:
            raise serializers.ValidationError({"check_in_date": "Check-in date must be today or in the future."})
        if room.status != RoomStatus.AVAILABLE:
            raise serializers.ValidationError({"room_id": "Room is not available for booking."})
        if attrs["guest_count"] > room.max_occupancy:
            raise serializers.ValidationError(
                {"guest_count": f"Room allows maximum {room.max_occupancy} guests."}
            )
        if not room.is_available_for(attrs["check_in_date"], attrs["check_out_date"]):
            raise serializers.ValidationError({"room_id": "Room is not available for the selected dates."})
        from apps.bookings.models import BookingHold
        now = timezone.now()
        overlapping_hold = BookingHold.objects.filter(
            room=room,
            is_active=True,
            expires_at__gt=now,
        ).exclude(user_id=self.context["request"].user.id).exists()
        if overlapping_hold:
            raise serializers.ValidationError(
                {"room_id": "Room is currently on hold by another guest. Try again later."}
            )
        nights = (attrs["check_out_date"] - attrs["check_in_date"]).days
        base = room.price_per_night * nights
        tax = base * _tax_rate()
        attrs["total_price"] = base + tax
        return attrs

    def create(self, validated_data):
        request = self.context.get("request")
        user = request.user if request and request.user.is_authenticated else None
        return Booking.objects.create(user=user, **validated_data)


class CancellationSerializer(serializers.Serializer):
    """Read-only: refund amount calculation based on policy."""
    refund_percentage = serializers.DecimalField(max_digits=5, decimal_places=2, read_only=True)
    refund_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    policy_note = serializers.CharField(read_only=True)

    @staticmethod
    def get_refund_for_booking(booking):
        pct = _calculate_refund_percentage(booking.check_in_date)
        amount = (booking.total_price * pct).quantize(Decimal("0.01"))
        if pct >= 1:
            note = "Full refund (cancelled more than 7 days before check-in)."
        elif pct >= Decimal("0.5"):
            note = "50% refund (cancelled 3-7 days before check-in)."
        elif pct >= Decimal("0.25"):
            note = "25% refund (cancelled 1-3 days before check-in)."
        else:
            note = "No refund (cancelled less than 24 hours before check-in)."
        return {"refund_percentage": float(pct * 100), "refund_amount": amount, "policy_note": note}


class BookingHoldSerializer(serializers.ModelSerializer):
    """Create hold: room_id (uuid); response includes expires_at."""
    room_id = serializers.UUIDField(write_only=True)
    expires_at = serializers.DateTimeField(read_only=True)

    class Meta:
        model = BookingHold
        fields = ["id", "room_id", "expires_at", "is_active", "created_at"]
        read_only_fields = ["expires_at", "is_active", "created_at"]

    def validate_room_id(self, value):
        try:
            Room.objects.get(uuid=value)
        except Room.DoesNotExist:
            raise serializers.ValidationError("Room not found.")
        return value

    def create(self, validated_data):
        room_uuid = validated_data.pop("room_id")
        room = Room.objects.get(uuid=room_uuid)
        validated_data["room"] = room
        validated_data["user"] = self.context["request"].user
        validated_data["expires_at"] = timezone.now() + timedelta(minutes=10)
        return super().create(validated_data)


class ReviewSerializer(serializers.ModelSerializer):
    """Create/list review for completed booking; booking_id (uuid) for create."""
    booking_id = serializers.UUIDField(write_only=True, required=False)
    booking = serializers.PrimaryKeyRelatedField(queryset=Booking.objects.all(), required=False)

    class Meta:
        model = Review
        fields = ["id", "booking", "booking_id", "rating", "comment", "verified", "created_at"]
        read_only_fields = ["verified", "created_at"]

    def validate_booking_id(self, value):
        try:
            Booking.objects.get(uuid=value)
        except Booking.DoesNotExist:
            raise serializers.ValidationError("Booking not found.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        booking = attrs.get("booking")
        booking_id = attrs.pop("booking_id", None)
        if booking_id and not booking:
            try:
                booking = Booking.objects.get(uuid=booking_id)
            except Booking.DoesNotExist:
                raise serializers.ValidationError({"booking_id": "Booking not found."})
            if request and request.user and booking.user_id != request.user.id:
                raise serializers.ValidationError({"booking_id": "You can only review your own bookings."})
            if booking.booking_status != BookingStatus.COMPLETED:
                raise serializers.ValidationError({"booking_id": "Can only review completed bookings."})
            if getattr(booking, "review", None):
                raise serializers.ValidationError({"booking_id": "This booking already has a review."})
            attrs["booking"] = booking
        if booking and booking.booking_status != BookingStatus.COMPLETED:
            raise serializers.ValidationError("Can only review completed bookings.")
        if booking and getattr(booking, "review", None):
            raise serializers.ValidationError("This booking already has a review.")
        return attrs
