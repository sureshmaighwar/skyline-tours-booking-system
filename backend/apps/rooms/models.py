"""
Rooms app models - RoomType, Amenity, Room with full specifications.
"""
import uuid
from django.db import models


class RoomType(models.Model):
    """Room type: single, double, twin, suite."""
    code = models.CharField(max_length=20, unique=True)  # single, double, twin, suite
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rooms_roomtype"
        ordering = ["code"]

    def __str__(self):
        return self.name


class Amenity(models.Model):
    """Amenity that can be attached to rooms (e.g. WiFi, AC)."""
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    icon = models.CharField(max_length=50, blank=True)  # optional icon name for UI
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "rooms_amenity"
        ordering = ["code"]
        verbose_name_plural = "Amenities"

    def __str__(self):
        return self.name


class RoomStatus(models.TextChoices):
    AVAILABLE = "available", "Available"
    BOOKED = "booked", "Booked"
    MAINTENANCE = "maintenance", "Maintenance"


class Room(models.Model):
    """
    Room with UUID for API, room_number, type, size, price, images, amenities, status.
    """
    id = models.BigAutoField(primary_key=True)  # keep for FK from bookings
    uuid = models.UUIDField(unique=True, default=uuid.uuid4, editable=False, db_index=True)
    room_number = models.CharField(max_length=10, unique=True)
    room_type = models.ForeignKey(
        RoomType,
        on_delete=models.PROTECT,
        related_name="rooms",
        null=True,
        blank=True,
    )
    bed_type = models.CharField(max_length=100, blank=True)  # e.g. King, Queen
    room_size_sqft = models.IntegerField(null=True, blank=True)
    bed_size = models.CharField(max_length=50, blank=True)
    price_per_night = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    description = models.TextField(blank=True)
    images = models.JSONField(default=list, blank=True)  # list of image URLs
    amenities = models.ManyToManyField(
        Amenity,
        related_name="rooms",
        blank=True,
    )
    status = models.CharField(
        max_length=20,
        choices=RoomStatus.choices,
        default=RoomStatus.AVAILABLE,
    )
    floor_number = models.IntegerField(default=1)
    max_occupancy = models.PositiveIntegerField(default=1)
    number_of_beds = models.PositiveIntegerField(default=1)
    number_of_washrooms = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    # Legacy (from initial migration)
    name = models.CharField(max_length=255, blank=True)
    capacity = models.PositiveIntegerField(default=1)
    is_available = models.BooleanField(default=True)

    class Meta:
        db_table = "rooms_room"
        ordering = ["floor_number", "room_number"]

    def __str__(self):
        return f"Room {self.room_number}"

    def is_available_for(self, check_in, check_out):
        """
        Return True if this room is available for the given date range.
        Checks status != maintenance and no overlapping confirmed/active bookings.
        """
        from apps.bookings.models import Booking, BookingStatus
        if self.status == RoomStatus.MAINTENANCE:
            return False
        if self.status == RoomStatus.AVAILABLE:
            overlap = Booking.objects.filter(
                room=self,
            ).exclude(
                booking_status=BookingStatus.CANCELLED,
            ).filter(
                check_in_date__lt=check_out,
                check_out_date__gt=check_in,
            ).exists()
            return not overlap
        return False
