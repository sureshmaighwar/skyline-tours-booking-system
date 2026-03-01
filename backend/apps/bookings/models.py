"""
Bookings app models - Booking, BookingHold, Review.
"""
import uuid
from django.db import models
from django.conf import settings
from django.utils import timezone
from django.core.validators import MinValueValidator, MaxValueValidator


def generate_booking_reference():
    """Generate unique booking reference e.g. SKY-20250224-A1B2."""
    from django.utils import timezone
    import random
    import string
    date_part = timezone.now().strftime("%Y%m%d")
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"SKY-{date_part}-{suffix}"


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PAID = "paid", "Paid"
    REFUNDED = "refunded", "Refunded"


class BookingStatus(models.TextChoices):
    CONFIRMED = "confirmed", "Confirmed"
    CANCELLED = "cancelled", "Cancelled"
    COMPLETED = "completed", "Completed"


class Booking(models.Model):
    """
    Booking with UUID for API, user (SET_NULL), room (RESTRICT), dates, total_price,
    payment_status, booking_status, guest_count, special_requests, booking_reference.
    """
    id = models.BigAutoField(primary_key=True)
    uuid = models.UUIDField(unique=True, default=uuid.uuid4, editable=False, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="bookings",
        null=True,
        blank=True,
    )
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.RESTRICT,
        related_name="bookings",
    )
    check_in_date = models.DateField()
    check_out_date = models.DateField()
    total_price = models.DecimalField(max_digits=12, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )
    booking_status = models.CharField(
        max_length=20,
        choices=BookingStatus.choices,
        default=BookingStatus.CONFIRMED,
    )
    guest_count = models.PositiveIntegerField(default=1)
    special_requests = models.TextField(blank=True)
    external_gateway_ref = models.CharField(max_length=255, blank=True, db_index=True)
    booking_reference = models.CharField(max_length=32, unique=True, db_index=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    # Legacy (from initial migration)
    check_in = models.DateField(null=True, blank=True)
    check_out = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, blank=True)
    guest_name = models.CharField(max_length=255, blank=True)
    guest_email = models.EmailField(blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        db_table = "bookings_booking"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.booking_reference} - {self.room} ({self.check_in_date} to {self.check_out_date})"

    def save(self, *args, **kwargs):
        if not self.booking_reference:
            while True:
                ref = generate_booking_reference()
                if not Booking.objects.filter(booking_reference=ref).exists():
                    self.booking_reference = ref
                    break
        if self.check_in_date and not self.check_in:
            self.check_in = self.check_in_date
        if self.check_out_date and not self.check_out:
            self.check_out = self.check_out_date
        super().save(*args, **kwargs)


class BookingHold(models.Model):
    """10-minute reservation hold; Redis TTL + Celery task for expiration."""
    room = models.ForeignKey(
        "rooms.Room",
        on_delete=models.CASCADE,
        related_name="booking_holds",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="booking_holds",
    )
    expires_at = models.DateTimeField(db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "bookings_bookinghold"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Hold {self.room_id} by {self.user_id} until {self.expires_at}"

    @property
    def is_expired(self):
        return timezone.now() >= self.expires_at


class Review(models.Model):
    """Verified guest review linked to a completed booking."""
    booking = models.OneToOneField(
        Booking,
        on_delete=models.CASCADE,
        related_name="review",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    comment = models.TextField()
    verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "bookings_review"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Review {self.rating}/5 for {self.booking_id}"
