"""
DRF serializers — public.reservation (FinalDB) + holds/reviews extensions.
"""
from decimal import Decimal
from datetime import timedelta
import logging
import re

from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers
from django.utils import timezone
from django.utils.html import strip_tags

from .models import (
    Reservation,
    BookingHold,
    Review,
    PaymentStatus,
    BookingStatus,
    Platform,
    CancelationReason,
)
from apps.accounts.models import UserRole
from apps.rooms.models import Room
from apps.rooms.serializers import RoomListSerializer

logger = logging.getLogger(__name__)

GUEST_PHONE_RE = re.compile(r"^\+?[1-9]\d{7,14}$")


def _tax_rate():
    from django.conf import settings

    return Decimal(str(getattr(settings, "BOOKING_TAX_RATE", "0.10")))


def _calculate_refund_percentage(check_in_date):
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


class PlatformSerializer(serializers.ModelSerializer):
    class Meta:
        model = Platform
        fields = ["id", "name", "commission_rate"]
        read_only_fields = ["id"]


class CancelationReasonSerializer(serializers.ModelSerializer):
    class Meta:
        model = CancelationReason
        fields = [
            "id",
            "reason",
            "category",
            "is_refundable",
            "default_refund_rate",
        ]
        read_only_fields = ["id"]


class ReservationSerializer(serializers.ModelSerializer):
    """New-schema reservation row (read + staff write); guest snapshot fields preserved."""

    user_name = serializers.SerializerMethodField()
    room_number = serializers.CharField(source="room.room_number", read_only=True)
    room_name = serializers.CharField(source="room.room_name", read_only=True, allow_null=True)
    platform_name = serializers.CharField(source="platform.name", read_only=True, allow_null=True)
    cancelation_reason_text = serializers.CharField(
        source="cancelation_reason.reason", read_only=True, allow_null=True
    )
    cancelation_reason_detail = CancelationReasonSerializer(
        source="cancelation_reason", read_only=True, allow_null=True
    )
    room_id = serializers.IntegerField(read_only=True)
    guest_email = serializers.SerializerMethodField()
    guest_phone = serializers.SerializerMethodField()
    guest_first_name = serializers.SerializerMethodField()
    guest_last_name = serializers.SerializerMethodField()
    newsletter_subscribed = serializers.SerializerMethodField()
    is_guest_booking = serializers.SerializerMethodField()
    ota_extranet_url = serializers.SerializerMethodField()
    ota_property_name = serializers.SerializerMethodField()
    ota_room_label = serializers.SerializerMethodField()

    class Meta:
        model = Reservation
        fields = [
            "id",
            "user",
            "user_name",
            "room",
            "room_id",
            "room_number",
            "room_name",
            "platform",
            "platform_name",
            "ota_source",
            "ota_reservation_id",
            "ota_extranet_url",
            "ota_property_name",
            "ota_room_label",
            "creation_date",
            "check_in",
            "check_out",
            "notes",
            "total_payment",
            "actually_paid",
            "confirmed",
            "confirmation_date",
            "confirmed_by",
            "cancelation_reason",
            "cancelation_reason_text",
            "cancelation_reason_detail",
            "canceled",
            "cancelation_date",
            "canceled_by",
            "cancelation_note",
            "cancelation_policy_rate",
            "hold",
            "holding_date",
            "held_by",
            "created_at",
            "updated_at",
            "guest_email",
            "guest_phone",
            "guest_first_name",
            "guest_last_name",
            "newsletter_subscribed",
            "is_guest_booking",
        ]
        read_only_fields = [
            "creation_date",
            "created_at",
            "updated_at",
            "actually_paid",
        ]

    def get_user_name(self, obj):
        if not obj.user_id:
            return ""
        u = obj.user
        parts = [(u.first_name or "").strip(), (u.last_name or "").strip()]
        name = " ".join(p for p in parts if p).strip()
        return name or (getattr(u, "email", None) or "")

    def get_guest_email(self, obj):
        return obj.guest_email

    def get_guest_phone(self, obj):
        return obj.guest_phone

    def get_guest_first_name(self, obj):
        return obj.guest_first_name

    def get_guest_last_name(self, obj):
        return obj.guest_last_name

    def get_newsletter_subscribed(self, obj):
        return obj.newsletter_subscribed

    def get_is_guest_booking(self, obj):
        return obj.is_guest_booking

    def get_ota_extranet_url(self, obj):
        return obj.ota_extranet_url

    def get_ota_property_name(self, obj):
        return obj.ota_property_name

    def get_ota_room_label(self, obj):
        return obj.ota_room_label

    def validate(self, attrs):
        check_in = attrs.get("check_in") or getattr(self.instance, "check_in", None)
        check_out = attrs.get("check_out") or getattr(self.instance, "check_out", None)
        if check_in and check_out and check_out <= check_in:
            raise serializers.ValidationError({"check_out": "Must be after check_in."})
        tp = attrs.get("total_payment")
        if tp is not None and tp < 0:
            raise serializers.ValidationError({"total_payment": "Must be >= 0."})
        ap = attrs.get("actually_paid")
        if ap is not None and tp is not None and ap > tp:
            raise serializers.ValidationError({"actually_paid": "Must not exceed total_payment."})
        if ap is not None and self.instance and tp is None:
            if ap > self.instance.total_payment:
                raise serializers.ValidationError({"actually_paid": "Must not exceed total_payment."})
        rate = attrs.get("cancelation_policy_rate")
        if rate is not None and (rate < Decimal("0") or rate > Decimal("1")):
            raise serializers.ValidationError(
                {"cancelation_policy_rate": "Must be between 0.00 and 1.00."}
            )
        return attrs


class ReservationQuickCreateSerializer(serializers.Serializer):
    """Minimal POST /reservations/create/ body (guest or staff)."""

    room_id = serializers.IntegerField()
    check_in = serializers.DateField()
    check_out = serializers.DateField()
    total_payment = serializers.DecimalField(max_digits=10, decimal_places=2)
    platform_id = serializers.IntegerField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    user_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        if attrs["check_out"] <= attrs["check_in"]:
            raise serializers.ValidationError({"check_out": "Must be after check_in."})
        if attrs["total_payment"] < 0:
            raise serializers.ValidationError({"total_payment": "Must be >= 0."})
        try:
            room = Room.objects.select_related("room_status").get(pk=attrs["room_id"])
        except Room.DoesNotExist as exc:
            raise serializers.ValidationError({"room_id": "Room not found."}) from exc
        attrs["room"] = room
        today = timezone.now().date()
        if attrs["check_in"] < today:
            raise serializers.ValidationError({"check_in": "Check-in must be today or later."})
        if (room.status or "").lower() != "available" or not room.is_available:
            raise serializers.ValidationError({"room_id": "Room is not available for booking."})
        if not room.is_available_for(attrs["check_in"], attrs["check_out"]):
            raise serializers.ValidationError(
                {"room_id": "Room is not available for the selected dates."}
            )
        return attrs


class ReservationListSerializer(serializers.ModelSerializer):
    """List with nested room for convenience (room is not duplicated on reservation row)."""

    id = serializers.IntegerField(read_only=True)
    room = RoomListSerializer(read_only=True)

    class Meta:
        model = Reservation
        fields = [
            "id",
            "user_id",
            "room_id",
            "platform_id",
            "room",
            "check_in",
            "check_out",
            "total_payment",
            "actually_paid",
            "confirmed",
            "canceled",
            "hold",
        ]


class ReservationDetailSerializer(ReservationSerializer):
    """Full reservation representation (same fields as ReservationSerializer)."""


class ReservationStaffSerializer(serializers.ModelSerializer):
    """Staff-only PATCH — cannot change id, user_id, room_id."""

    cancelation_reason = serializers.CharField(
        source="cancelation_note", required=False, allow_blank=True, max_length=2000
    )

    class Meta:
        model = Reservation
        fields = [
            "platform_id",
            "check_in",
            "check_out",
            "total_payment",
            "actually_paid",
            "confirmed",
            "confirmation_date",
            "confirmed_by",
            "canceled",
            "cancelation_date",
            "canceled_by",
            "cancelation_reason",
            "cancelation_policy_rate",
            "hold",
            "holding_date",
            "held_by",
        ]
        extra_kwargs = {
            "platform_id": {"required": False, "allow_null": True},
        }

    def validate(self, attrs):
        inst = self.instance
        check_in = attrs.get("check_in", inst.check_in if inst else None)
        check_out = attrs.get("check_out", inst.check_out if inst else None)
        if check_in and check_out and check_out <= check_in:
            raise serializers.ValidationError({"check_out": "Must be after check_in."})
        tp = attrs.get("total_payment", inst.total_payment if inst else None)
        ap = attrs.get("actually_paid", inst.actually_paid if inst else None)
        if tp is not None and tp < 0:
            raise serializers.ValidationError({"total_payment": "Must be >= 0."})
        if ap is not None and tp is not None and ap > tp:
            raise serializers.ValidationError({"actually_paid": "Must not exceed total_payment."})
        rate = attrs.get("cancelation_policy_rate")
        if rate is not None and (rate < Decimal("0") or rate > Decimal("1")):
            raise serializers.ValidationError(
                {"cancelation_policy_rate": "Must be between 0.00 and 1.00."}
            )
        return attrs


def _resolve_room(room_value):
    if room_value is None:
        raise serializers.ValidationError({"room": "Room is required."})
    s = str(room_value).strip()
    if s.isdigit():
        try:
            return Room.objects.get(pk=int(s))
        except Room.DoesNotExist as exc:
            raise serializers.ValidationError({"room": "Room not found."}) from exc
    raise serializers.ValidationError({"room": "Room not found (use numeric room id)."})


class ReservationCreateSerializer(serializers.ModelSerializer):
    """Create reservation: room id, dates; guest fields for anonymous users."""

    room_id = serializers.CharField(write_only=True, required=False)
    room = serializers.IntegerField(write_only=True, required=False)
    check_in = serializers.DateField()
    check_out = serializers.DateField()
    platform_id = serializers.IntegerField(required=False, allow_null=True)
    guest_count = serializers.IntegerField(default=1, min_value=1)
    special_requests = serializers.CharField(required=False, allow_blank=True)
    guest_name = serializers.CharField(required=False, allow_blank=True, max_length=255)
    guest_email = serializers.EmailField(required=False, allow_blank=True)
    guest_phone = serializers.CharField(required=False, allow_blank=True, max_length=32)
    guest_address = serializers.CharField(required=False, allow_blank=True, max_length=255)
    guest_id_number = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=50)
    guest_first_name = serializers.CharField(required=False, allow_blank=True, max_length=100)
    guest_last_name = serializers.CharField(required=False, allow_blank=True, max_length=100)
    agree_to_terms = serializers.BooleanField(required=False, default=True)
    newsletter_subscription = serializers.BooleanField(required=False, default=True)
    newsletter_subscribed = serializers.BooleanField(required=False)
    product_announcement_opt_in = serializers.BooleanField(
        required=False,
        default=False,
        help_text="Opt in to rare product / maintenance emails (registered customers only; stored on user).",
    )

    class Meta:
        model = Reservation
        fields = [
            "room_id",
            "room",
            "check_in",
            "check_out",
            "platform_id",
            "guest_count",
            "special_requests",
            "guest_name",
            "guest_email",
            "guest_phone",
            "guest_address",
            "guest_id_number",
            "guest_first_name",
            "guest_last_name",
            "agree_to_terms",
            "newsletter_subscription",
            "newsletter_subscribed",
            "product_announcement_opt_in",
        ]

    def validate(self, attrs):
        room_id = attrs.pop("room_id", None)
        room_pk = attrs.pop("room", None)
        room_value = room_id or room_pk
        if room_value is None:
            raise serializers.ValidationError({"room": "Room is required."})
        room = _resolve_room(room_value)
        attrs["room"] = room
        if attrs["check_out"] <= attrs["check_in"]:
            raise serializers.ValidationError({"check_out": "Must be after check_in."})
        today = timezone.now().date()
        if attrs["check_in"] < today:
            raise serializers.ValidationError({"check_in": "Check-in date must be today or in the future."})
        if (room.status or "").lower() != "available" or not room.is_available:
            raise serializers.ValidationError({"room_id": "Room is not available for booking."})
        if attrs["guest_count"] > room.capacity:
            raise serializers.ValidationError(
                {"guest_count": f"Room allows maximum {room.capacity} guests."}
            )
        if not room.is_available_for(attrs["check_in"], attrs["check_out"]):
            raise serializers.ValidationError({"room_id": "Room is not available for the selected dates."})
        request = self.context.get("request")
        is_authenticated = bool(request and request.user and request.user.is_authenticated)
        guest_email = attrs.get("guest_email")
        guest_phone = attrs.get("guest_phone")

        attrs["guest_name"] = strip_tags((attrs.get("guest_name") or "").strip())
        attrs["guest_first_name"] = strip_tags((attrs.get("guest_first_name") or "").strip())
        attrs["guest_last_name"] = strip_tags((attrs.get("guest_last_name") or "").strip())
        if attrs["guest_name"] and (not attrs["guest_first_name"] or not attrs["guest_last_name"]):
            parts = attrs["guest_name"].split(None, 1)
            if not attrs["guest_first_name"]:
                attrs["guest_first_name"] = parts[0] if parts else ""
            if not attrs["guest_last_name"]:
                # Single-token names must still yield a last name for guest validation.
                attrs["guest_last_name"] = parts[1] if len(parts) > 1 else (parts[0] if parts else "")

        if not is_authenticated:
            if not guest_email:
                raise serializers.ValidationError({"guest_email": "Guest email is required."})
            if not guest_phone:
                raise serializers.ValidationError({"guest_phone": "Guest phone is required."})
            if not GUEST_PHONE_RE.match(str(guest_phone).strip()):
                raise serializers.ValidationError({"guest_phone": "Enter a valid international phone number."})
            fn = attrs["guest_first_name"]
            ln = attrs["guest_last_name"]
            if not fn or not ln:
                raise serializers.ValidationError(
                    {
                        "guest_name": "Provide guest full name or both guest_first_name and guest_last_name.",
                        "guest_first_name": "Required with guest_last_name if guest_name is omitted.",
                        "guest_last_name": "Required with guest_first_name if guest_name is omitted.",
                    }
                )
            gid = (attrs.get("guest_id_number") or "").strip()
            if not gid:
                raise serializers.ValidationError(
                    {"guest_id_number": "ID or passport number is required for guest booking."}
                )
            if len(gid) < 5:
                raise serializers.ValidationError(
                    {"guest_id_number": "ID or passport number must be at least 5 characters."}
                )
            if attrs.get("agree_to_terms") is not True:
                raise serializers.ValidationError({"agree_to_terms": "You must agree to terms before booking."})
        elif request and request.user.is_authenticated:
            r = getattr(request.user, "role", None)
            if r == UserRole.CUSTOMER.value:
                uid_in = attrs.get("user_id") or self.initial_data.get("user_id")
                if uid_in is not None and int(uid_in) != int(request.user.pk):
                    raise serializers.ValidationError("Customers can only book for themselves.")
                u_raw = self.initial_data.get("user")
                if u_raw is not None:
                    try:
                        if isinstance(u_raw, dict):
                            uid_other = int(u_raw.get("id", u_raw.get("pk", 0)))
                        else:
                            uid_other = int(u_raw)
                    except (TypeError, ValueError):
                        uid_other = None
                    if uid_other and uid_other != int(request.user.pk):
                        raise serializers.ValidationError("Customers can only book for themselves.")
            gid_auth = (attrs.get("guest_id_number") or "").strip()
            if gid_auth and len(gid_auth) < 5:
                raise serializers.ValidationError(
                    {"guest_id_number": "ID or passport number must be at least 5 characters."}
                )
        now = timezone.now()
        uid = request.user.id if request and request.user.is_authenticated else None
        hold_qs = BookingHold.objects.filter(
            room=room,
            is_active=True,
            expires_at__gt=now,
        )
        if uid is not None:
            hold_qs = hold_qs.exclude(user_id=uid)
        if hold_qs.exists():
            raise serializers.ValidationError(
                {"room_id": "Room is currently on hold by another guest. Try again later."}
            )
        nights = (attrs["check_out"] - attrs["check_in"]).days
        base = room.price_per_night * nights
        tax = base * _tax_rate()
        self._total_payment = base + tax
        normalized_email = (guest_email or "").strip().lower()
        attrs["guest_email"] = normalized_email
        attrs["guest_phone"] = strip_tags((attrs.get("guest_phone") or "").strip())
        attrs["guest_address"] = strip_tags((attrs.get("guest_address") or "").strip())
        attrs["special_requests"] = strip_tags((attrs.get("special_requests") or "").strip())
        if normalized_email:
            dup_q = Q(
                room=room,
                check_in=attrs["check_in"],
                check_out=attrs["check_out"],
                canceled=False,
            )
            if is_authenticated:
                dup_q &= Q(user_id=request.user.id)
            else:
                dup_q &= Q(user__email__iexact=normalized_email)
            if Reservation.objects.filter(dup_q).exists():
                raise serializers.ValidationError({"guest_email": "Duplicate reservation for same room and dates."})
        return attrs

    def create(self, validated_data):
        request = self.context.get("request")
        user = request.user if request and request.user.is_authenticated else None
        validated_data.pop("address", None)
        agree_to_terms = validated_data.pop("agree_to_terms", True)
        sub_explicit = validated_data.pop("newsletter_subscribed", None)
        newsletter_subscribed = (
            sub_explicit if sub_explicit is not None else validated_data.pop("newsletter_subscription", True)
        )
        prod_ann = bool(validated_data.pop("product_announcement_opt_in", False))
        _ = agree_to_terms
        room = validated_data.pop("room")
        check_in = validated_data.pop("check_in")
        check_out = validated_data.pop("check_out")
        platform_id = validated_data.pop("platform_id", None)
        validated_data.pop("guest_count", 1)
        special = (validated_data.pop("special_requests", None) or "").strip()
        gid_raw = validated_data.pop("guest_id_number", None)
        guest_id_number = (gid_raw or "").strip() or None
        validated_data.pop("guest_name", None)
        guest_email = (validated_data.pop("guest_email", "") or "").strip().lower()
        guest_phone = (validated_data.pop("guest_phone", "") or "").strip()
        g_first = (validated_data.pop("guest_first_name", "") or "").strip()
        g_last = (validated_data.pop("guest_last_name", "") or "").strip()
        validated_data.pop("guest_address", None)

        platform = None
        if platform_id is not None:
            try:
                platform = Platform.objects.get(pk=platform_id)
            except Platform.DoesNotExist:
                platform = None

        is_guest_booking = user is None
        if user is None:
            User = get_user_model()
            base_username = guest_email.split("@")[0][:150]
            uname = base_username
            n = 0
            while User.objects.filter(username__iexact=uname).exists():
                n += 1
                uname = f"{base_username[:140]}_{n}"
            user = User.objects.create_user(
                username=uname,
                email=guest_email,
                password=None,
                first_name=g_first,
                last_name=g_last,
                phone=guest_phone or "",
                role=UserRole.CUSTOMER,
                product_announcement_opt_in=prod_ann,
            )
        else:
            if not guest_email:
                guest_email = (getattr(user, "email", "") or "").strip().lower()
            if not guest_phone:
                guest_phone = (getattr(user, "phone", "") or "").strip()
            if not g_first:
                g_first = (user.first_name or "").strip()
            if not g_last:
                g_last = (user.last_name or "").strip()

        total_payment = getattr(self, "_total_payment", None)
        if total_payment is None:
            nights = (check_out - check_in).days
            base = room.price_per_night * nights
            total_payment = base + base * _tax_rate()
        reservation = Reservation.objects.create(
            user=user,
            room=room,
            platform=platform,
            check_in=check_in,
            check_out=check_out,
            total_payment=total_payment,
            actually_paid=0,
            confirmed=False,
            notes=special or None,
        )
        reservation.guest_email = guest_email or None
        reservation.guest_phone = guest_phone or None
        reservation.guest_id_number = guest_id_number
        reservation.guest_first_name = g_first or None
        reservation.guest_last_name = g_last or None
        reservation.newsletter_subscribed = bool(newsletter_subscribed)
        reservation.is_guest_booking = is_guest_booking
        reservation.save(update_fields=["notes"])
        if is_guest_booking and newsletter_subscribed:
            logger.info(
                "guest_newsletter_opt_in reservation_id=%s email=%s",
                reservation.pk,
                guest_email,
            )
        if prod_ann and user and not is_guest_booking:
            User.objects.filter(pk=user.pk).update(product_announcement_opt_in=True)
        return reservation


class GuestReservationCreateSerializer(ReservationCreateSerializer):
    """Anonymous reservation payload."""

    guest_email = serializers.EmailField(required=True)
    guest_phone = serializers.CharField(required=True, max_length=32)
    guest_name = serializers.CharField(required=False, allow_blank=True, max_length=255)
    guest_first_name = serializers.CharField(required=False, allow_blank=True, max_length=100)
    guest_last_name = serializers.CharField(required=False, allow_blank=True, max_length=100)
    guest_id_number = serializers.CharField(write_only=True, required=True, max_length=50)
    address = serializers.CharField(required=False, allow_blank=True)
    agree_to_terms = serializers.BooleanField(required=True)
    newsletter_subscription = serializers.BooleanField(required=False, default=True)

    class Meta(ReservationCreateSerializer.Meta):
        fields = ReservationCreateSerializer.Meta.fields + [
            "guest_name",
            "guest_first_name",
            "guest_last_name",
            "guest_email",
            "guest_phone",
            "guest_id_number",
            "address",
            "agree_to_terms",
            "newsletter_subscription",
        ]

    def validate(self, attrs):
        attrs["guest_address"] = attrs.get("address", "")
        return super().validate(attrs)


class ReservationCancelSerializer(serializers.Serializer):
    cancelation_reason = serializers.CharField(max_length=255, required=False, allow_blank=True)


class ReservationHoldSerializer(serializers.Serializer):
    """Set hold metadata (held_by)."""

    held_by = serializers.CharField(max_length=100, required=False, allow_blank=True)


class CancellationPolicySerializer(serializers.Serializer):
    """Refund policy helper."""

    refund_percentage = serializers.DecimalField(max_digits=5, decimal_places=2, read_only=True)
    refund_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    policy_note = serializers.CharField(read_only=True)

    @staticmethod
    def get_refund_for_reservation(reservation):
        pct = _calculate_refund_percentage(reservation.check_in)
        amount = (reservation.total_payment * pct).quantize(Decimal("0.01"))
        if pct >= 1:
            note = "Full refund (cancelled more than 7 days before check-in)."
        elif pct >= Decimal("0.5"):
            note = "50% refund (cancelled 3-7 days before check-in)."
        elif pct >= Decimal("0.25"):
            note = "25% refund (cancelled 1-3 days before check-in)."
        else:
            note = "No refund (cancelled less than 24 hours before check-in)."
        return {"refund_percentage": float(pct * 100), "refund_amount": amount, "policy_note": note}

    @staticmethod
    def get_refund_for_booking(booking):
        """Alias for admin / legacy callers (same as get_refund_for_reservation)."""
        return CancellationPolicySerializer.get_refund_for_reservation(booking)


# Backward compatibility
CancellationSerializer = CancellationPolicySerializer


class ReservationHoldRecordSerializer(serializers.ModelSerializer):
    """Room hold (BookingHold) — separate from reservation.hold flag."""

    room_id = serializers.IntegerField(write_only=True)
    expires_at = serializers.DateTimeField(read_only=True)

    class Meta:
        model = BookingHold
        fields = ["id", "room_id", "expires_at", "is_active", "created_at"]
        read_only_fields = ["expires_at", "is_active", "created_at"]

    def validate_room_id(self, value):
        try:
            Room.objects.get(pk=value)
        except Room.DoesNotExist as exc:
            raise serializers.ValidationError("Room not found.") from exc
        return value

    def create(self, validated_data):
        room_pk = validated_data.pop("room_id")
        room = Room.objects.get(pk=room_pk)
        validated_data["room"] = room
        validated_data["user"] = self.context["request"].user
        validated_data["expires_at"] = timezone.now() + timedelta(minutes=10)
        return super().create(validated_data)


BookingHoldSerializer = ReservationHoldRecordSerializer


class ReviewSerializer(serializers.ModelSerializer):
    """Review linked to reservation (model FK field name: booking)."""

    reservation_id = serializers.PrimaryKeyRelatedField(
        queryset=Reservation.objects.all(),
        source="booking",
    )

    class Meta:
        model = Review
        fields = ["id", "reservation_id", "rating", "comment", "verified", "created_at"]
        read_only_fields = ["verified", "created_at"]

    def validate(self, attrs):
        request = self.context.get("request")
        reservation = attrs.get("booking")
        if reservation:
            if request and request.user and reservation.user_id != request.user.id:
                raise serializers.ValidationError({"reservation_id": "You can only review your own reservations."})
            if reservation.booking_status != BookingStatus.COMPLETED:
                raise serializers.ValidationError({"reservation_id": "Can only review completed reservations."})
            if getattr(reservation, "review", None):
                raise serializers.ValidationError({"reservation_id": "This reservation already has a review."})
        return attrs


# Backward compatibility (admin and legacy imports)
BookingListSerializer = ReservationListSerializer
BookingDetailSerializer = ReservationDetailSerializer
BookingCreateSerializer = ReservationCreateSerializer
GuestBookingSerializer = GuestReservationCreateSerializer
