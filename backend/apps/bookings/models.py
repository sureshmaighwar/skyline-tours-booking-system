"""
Bookings — new_schema: platforms, room_platforms, cancelation_reasons, reservations.
Guest checkout fields are not columns; they are stored in reservations.notes (JSON suffix).
"""
import json

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PAID = "paid", "Paid"
    REFUNDED = "refunded", "Refunded"


class BookingStatus(models.TextChoices):
    CONFIRMED = "confirmed", "Confirmed"
    CANCELLED = "cancelled", "Cancelled"
    COMPLETED = "completed", "Completed"


GUEST_NOTES_SENTINEL = "\n___GUEST_CHECKOUT_JSON___\n"


def _split_guest_notes(notes: str | None) -> tuple[str, dict]:
    if not notes:
        return "", {}
    if GUEST_NOTES_SENTINEL not in notes:
        return notes, {}
    base, _, rest = notes.partition(GUEST_NOTES_SENTINEL)
    try:
        return base.rstrip(), json.loads(rest.strip() or "{}")
    except json.JSONDecodeError:
        return notes or "", {}


def _merge_guest_notes(base: str, meta: dict) -> str:
    text, _ = _split_guest_notes(base)
    if not meta:
        return text
    return f"{text.rstrip()}{GUEST_NOTES_SENTINEL}{json.dumps(meta)}"


class CancelationReason(models.Model):
    """public.cancelation_reasons"""

    id = models.BigAutoField(primary_key=True)
    reason = models.CharField(max_length=255, db_column="reason")
    category = models.CharField(
        max_length=50, blank=True, null=True, db_column="category"
    )
    is_refundable = models.BooleanField(default=True, db_column="is_refundable")
    default_refund_rate = models.DecimalField(
        max_digits=3, decimal_places=2, default=1.00, db_column="default_refund_rate"
    )

    class Meta:
        db_table = "cancelation_reasons"

    def __str__(self):
        return self.reason


class Platform(models.Model):
    """public.platforms"""

    id = models.BigAutoField(primary_key=True)
    name = models.CharField(max_length=100, unique=True, db_column="name")
    description = models.TextField(
        blank=True, null=True, db_column="description"
    )
    joining_date = models.DateField(null=True, blank=True, db_column="joining_date")
    deactivation_date = models.DateField(null=True, blank=True, db_column="deactivation_date")
    commission_rate = models.DecimalField(
        max_digits=5, decimal_places=4, default=0.0000, db_column="commission_rate"
    )
    usd_exchange_rate = models.DecimalField(
        max_digits=10, decimal_places=4, default=1.0000, db_column="usd_exchange_rate"
    )
    is_active = models.BooleanField(default=True, db_column="is_active")
    created_at = models.DateTimeField(auto_now_add=True, db_column="created_at")
    updated_at = models.DateTimeField(auto_now=True, db_column="updated_at")

    class Meta:
        db_table = "platforms"
        ordering = ["name"]

    def __str__(self):
        return self.name


OTA_SOURCE_BOOKING_COM = "booking.com"


class OtaRoomMapping(models.Model):
    """
    Map Booking.com (or other OTA) room title text to a physical Room.
    First match wins by descending priority, then longest substring match.
    """

    platform = models.ForeignKey(
        Platform,
        on_delete=models.CASCADE,
        related_name="ota_room_mappings",
        db_column="platform_id",
    )
    match_substring = models.CharField(max_length=255, db_column="match_substring")
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="ota_room_mappings",
        db_column="room_id",
    )
    priority = models.PositiveSmallIntegerField(default=0, db_column="priority")

    class Meta:
        db_table = "ota_room_mappings"
        ordering = ["-priority", "-id"]
        indexes = [
            models.Index(fields=["platform_id"], name="idx_ota_room_map_platform"),
        ]

    def __str__(self):
        return f"{self.platform_id}: {self.match_substring!r} → room {self.room_id}"


class RoomPlatform(models.Model):
    """public.room_platforms — surrogate id + unique (room_id, platform_id)."""

    id = models.BigAutoField(primary_key=True)
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.CASCADE,
        db_column="room_id",
        related_name="room_platforms",
    )
    platform = models.ForeignKey(
        Platform,
        on_delete=models.RESTRICT,
        db_column="platform_id",
        related_name="room_platforms",
    )
    platform_price_usd = models.DecimalField(
        max_digits=10, decimal_places=2, db_column="platform_price_usd"
    )
    usd_exchange_rate = models.DecimalField(
        max_digits=10, decimal_places=4, default=1.0000, db_column="usd_exchange_rate"
    )
    description = models.TextField(blank=True, null=True, db_column="description")
    platform_room_url = models.CharField(
        max_length=500, blank=True, null=True, db_column="platform_room_url"
    )
    wifi = models.BooleanField(default=False, db_column="wifi")
    air_conditioning = models.BooleanField(default=False, db_column="air_conditioning")
    heating = models.BooleanField(default=False, db_column="heating")
    parking = models.BooleanField(default=False, db_column="parking")
    tv = models.BooleanField(default=False, db_column="tv")
    mini_bar = models.BooleanField(default=False, db_column="mini_bar")
    safe = models.BooleanField(default=False, db_column="safe")
    balcony = models.BooleanField(default=False, db_column="balcony")
    hair_dryer = models.BooleanField(default=False, db_column="hair_dryer")
    kitchen = models.BooleanField(default=False, db_column="kitchen")
    is_active = models.BooleanField(default=True, db_column="is_active")
    last_synced_at = models.DateTimeField(null=True, blank=True, db_column="last_synced_at")

    class Meta:
        db_table = "room_platforms"
        constraints = [
            models.UniqueConstraint(
                fields=["room", "platform"],
                name="room_platforms_unique",
            ),
        ]
        indexes = [
            models.Index(fields=["room_id"], name="idx_room_platforms_room_id"),
            models.Index(fields=["platform_id"], name="idx_room_platforms_platform_id"),
        ]

    def __str__(self):
        return f"{self.room_id}:{self.platform_id} @ {self.platform_price_usd}"

    @property
    def local_currency_price(self):
        return self.platform_price_usd * self.usd_exchange_rate


class Reservation(models.Model):
    """public.reservations"""

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reservations",
        db_column="user_id",
    )
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.RESTRICT,
        related_name="reservations",
        db_column="room_id",
    )
    platform = models.ForeignKey(
        Platform,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reservations",
        db_column="platform_id",
    )
    creation_date = models.DateTimeField(auto_now_add=True, db_column="creation_date")
    check_in = models.DateField(db_column="check_in")
    check_out = models.DateField(db_column="check_out")
    notes = models.TextField(blank=True, null=True, db_column="notes")
    total_payment = models.DecimalField(
        max_digits=10, decimal_places=2, db_column="total_payment"
    )
    actually_paid = models.DecimalField(
        max_digits=10, decimal_places=2, default=0, db_column="actually_paid"
    )
    confirmed = models.BooleanField(default=False, db_column="confirmed")
    confirmation_date = models.DateTimeField(
        null=True, blank=True, db_column="confirmation_date"
    )
    confirmed_by = models.CharField(
        max_length=100, blank=True, null=True, db_column="confirmed_by"
    )
    cancelation_reason = models.ForeignKey(
        CancelationReason,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reservations",
        db_column="cancelation_reason_id",
    )
    canceled = models.BooleanField(default=False, db_column="canceled")
    cancelation_date = models.DateTimeField(
        null=True, blank=True, db_column="cancelation_date"
    )
    canceled_by = models.CharField(
        max_length=100, blank=True, null=True, db_column="canceled_by"
    )
    cancelation_note = models.TextField(
        blank=True, null=True, db_column="cancelation_note"
    )
    cancelation_policy_rate = models.DecimalField(
        max_digits=3, decimal_places=2, default=1.00, db_column="cancelation_policy_rate"
    )
    hold = models.BooleanField(default=False, db_column="hold")
    holding_date = models.DateTimeField(null=True, blank=True, db_column="holding_date")
    held_by = models.CharField(max_length=100, blank=True, null=True, db_column="held_by")
    ota_source = models.CharField(
        max_length=32,
        blank=True,
        null=True,
        db_column="ota_source",
        help_text="e.g. booking.com when imported from extranet scraper",
    )
    ota_reservation_id = models.CharField(
        max_length=64,
        blank=True,
        null=True,
        db_column="ota_reservation_id",
        help_text="External reservation id (Booking res_id)",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_column="created_at")
    updated_at = models.DateTimeField(auto_now=True, db_column="updated_at")

    class Meta:
        db_table = "reservations"
        indexes = [
            models.Index(fields=["user_id"], name="idx_reservations_user_id"),
            models.Index(fields=["room_id"], name="idx_reservations_room_id"),
            models.Index(fields=["platform_id"], name="idx_reservations_platform_id"),
            models.Index(fields=["check_in", "check_out"], name="idx_reservations_dates"),
            models.Index(
                fields=["ota_source", "ota_reservation_id"],
                name="idx_reservations_ota_ref",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["ota_source", "ota_reservation_id"],
                name="uniq_reservation_ota_ref",
                condition=models.Q(ota_reservation_id__isnull=False)
                & ~models.Q(ota_reservation_id="")
                & models.Q(ota_source__isnull=False)
                & ~models.Q(ota_source=""),
            ),
        ]

    def __str__(self):
        return f"Reservation {self.pk} ({self.check_in} → {self.check_out})"

    def _guest_meta(self) -> dict:
        return _split_guest_notes(self.notes)[1]

    @property
    def guest_email(self):
        v = (self._guest_meta().get("guest_email") or "").strip()
        return v or None

    @guest_email.setter
    def guest_email(self, value):
        text, meta = _split_guest_notes(self.notes)
        if value:
            meta["guest_email"] = (value or "").strip().lower()
        else:
            meta.pop("guest_email", None)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def guest_phone(self):
        v = (self._guest_meta().get("guest_phone") or "").strip()
        return v or None

    @guest_phone.setter
    def guest_phone(self, value):
        text, meta = _split_guest_notes(self.notes)
        if value:
            meta["guest_phone"] = (value or "").strip()
        else:
            meta.pop("guest_phone", None)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def guest_id_number(self):
        v = (self._guest_meta().get("guest_id_number") or "").strip()
        return v or None

    @guest_id_number.setter
    def guest_id_number(self, value):
        text, meta = _split_guest_notes(self.notes)
        if value:
            meta["guest_id_number"] = (value or "").strip()
        else:
            meta.pop("guest_id_number", None)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def guest_first_name(self):
        v = (self._guest_meta().get("guest_first_name") or "").strip()
        return v or None

    @guest_first_name.setter
    def guest_first_name(self, value):
        text, meta = _split_guest_notes(self.notes)
        if value:
            meta["guest_first_name"] = (value or "").strip()
        else:
            meta.pop("guest_first_name", None)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def guest_last_name(self):
        v = (self._guest_meta().get("guest_last_name") or "").strip()
        return v or None

    @guest_last_name.setter
    def guest_last_name(self, value):
        text, meta = _split_guest_notes(self.notes)
        if value:
            meta["guest_last_name"] = (value or "").strip()
        else:
            meta.pop("guest_last_name", None)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def newsletter_subscribed(self):
        return bool(self._guest_meta().get("newsletter_subscribed", True))

    @newsletter_subscribed.setter
    def newsletter_subscribed(self, value):
        text, meta = _split_guest_notes(self.notes)
        meta["newsletter_subscribed"] = bool(value)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def is_guest_booking(self):
        return bool(self._guest_meta().get("is_guest_booking", False))

    @is_guest_booking.setter
    def is_guest_booking(self, value):
        text, meta = _split_guest_notes(self.notes)
        meta["is_guest_booking"] = bool(value)
        self.notes = _merge_guest_notes(text, meta)

    @property
    def check_in_date(self):
        return self.check_in

    @property
    def check_out_date(self):
        return self.check_out

    @property
    def total_price(self):
        return self.total_payment

    @property
    def booking_reference(self):
        return f"RES-{self.pk:08d}"

    @property
    def booking_status(self):
        today = timezone.now().date()
        if self.canceled:
            return BookingStatus.CANCELLED
        if self.confirmed and self.check_out < today:
            return BookingStatus.COMPLETED
        if self.confirmed:
            return BookingStatus.CONFIRMED
        return BookingStatus.CONFIRMED

    def get_booking_status_display(self):
        return dict(BookingStatus.choices).get(self.booking_status, "")

    @property
    def payment_status(self):
        if self.canceled:
            return PaymentStatus.REFUNDED
        if self.total_payment and self.actually_paid >= self.total_payment:
            return PaymentStatus.PAID
        return PaymentStatus.PENDING

    def get_payment_status_display(self):
        return dict(PaymentStatus.choices).get(self.payment_status, "")

    @property
    def created_at_display(self):
        return self.confirmation_date or self.holding_date or self.cancelation_date

    @property
    def updated_at_display(self):
        return self.cancelation_date or self.confirmation_date

    @property
    def guest_count(self):
        return 1

    @property
    def guest_name(self):
        parts = [self.guest_first_name or "", self.guest_last_name or ""]
        raw = " ".join(p for p in parts if p).strip()
        if raw:
            return raw
        if self.user_id and self.user:
            return (self.user.get_full_name() or "").strip()
        return ""

    @property
    def ota_extranet_url(self):
        return (self._guest_meta().get("ota_extranet_url") or "").strip() or None

    @property
    def ota_property_name(self):
        return (self._guest_meta().get("ota_property_name") or "").strip() or None

    @property
    def ota_room_label(self):
        return (self._guest_meta().get("ota_room_label") or "").strip() or None

    @property
    def is_guest(self):
        if self.is_guest_booking:
            return True
        if not self.user_id:
            return True
        return not self.user.has_usable_password()


Booking = Reservation


class BookingHold(models.Model):
    """
    Short-lived room lock for a user (expires_at), separate from reservation.hold.
    Django-managed; not part of core SQL seed tables.
    """

    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="booking_holds",
        db_column="room_id",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="booking_holds",
        db_column="user_id",
    )
    expires_at = models.DateTimeField(db_column="expires_at", db_index=True)
    is_active = models.BooleanField(default=True, db_column="is_active", db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_column="created_at")

    class Meta:
        db_table = "booking_holds"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Hold {self.room_id} by {self.user_id} until {self.expires_at}"


class Review(models.Model):
    """App extension — Django-managed table."""

    booking = models.OneToOneField(
        Reservation,
        on_delete=models.CASCADE,
        related_name="review",
        db_column="booking_id",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        db_column="rating",
    )
    comment = models.TextField(db_column="comment")
    verified = models.BooleanField(default=False, db_column="verified")
    created_at = models.DateTimeField(auto_now_add=True, db_column="created_at")

    class Meta:
        db_table = "bookings_review"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Review {self.rating}/5 for {self.booking_id}"
