"""
Rooms — aligned with new_schema.sql: room_status, room_type, buildings, rooms, room_images.
"""
from django.db import models


class RoomStatus(models.Model):
    """public.room_status"""

    id = models.BigAutoField(primary_key=True)
    status = models.CharField(max_length=50, unique=True, db_column="status")

    class Meta:
        db_table = "room_status"
        ordering = ["status"]

    def __str__(self):
        return self.status


class RoomType(models.Model):
    """public.room_type — catalog with default pricing and room defaults."""

    id = models.BigAutoField(primary_key=True)
    type = models.CharField(max_length=100, unique=True, db_column="type")
    default_price_usd = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        db_column="default_price_usd",
    )
    description = models.TextField(blank=True, default="", db_column="description")
    default_capacity = models.IntegerField(null=True, blank=True, db_column="default_capacity")
    default_area_m2 = models.DecimalField(
        max_digits=5,
        decimal_places=1,
        null=True,
        blank=True,
        db_column="default_area_m2",
    )
    default_floor_number = models.IntegerField(null=True, blank=True, db_column="default_floor_number")
    sort_order = models.IntegerField(default=0, db_column="sort_order")

    class Meta:
        db_table = "room_type"
        ordering = ["sort_order", "type"]

    def __str__(self):
        return self.type


class Building(models.Model):
    """public.buildings"""

    id = models.BigAutoField(primary_key=True)
    building_name = models.CharField(max_length=255, db_column="building_name")
    building_number = models.CharField(max_length=20, db_column="building_number")
    area = models.BigIntegerField(db_column="area")
    address = models.CharField(max_length=500, db_column="address")

    class Meta:
        db_table = "buildings"
        ordering = ["building_name"]

    def __str__(self):
        return self.building_name


class Floor(models.Model):
    """Catalog floor within a building (validates room.floor_number)."""

    id = models.BigAutoField(primary_key=True)
    building = models.ForeignKey(
        Building,
        on_delete=models.CASCADE,
        related_name="floors",
        db_column="building_id",
    )
    floor_number = models.IntegerField(db_column="floor_number")
    label = models.CharField(max_length=100, db_column="label")
    is_active = models.BooleanField(default=True, db_column="is_active")
    sort_order = models.IntegerField(default=0, db_column="sort_order")

    class Meta:
        db_table = "building_floors"
        ordering = ["building_id", "sort_order", "floor_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["building", "floor_number"],
                name="uniq_building_floor_number",
            )
        ]

    def __str__(self):
        return f"{self.building.building_name} — Floor {self.floor_number}"


class Room(models.Model):
    """public.rooms"""

    id = models.BigAutoField(primary_key=True)
    room_name = models.CharField(max_length=255, blank=True, null=True, db_column="room_name")
    room_number = models.CharField(max_length=20, unique=True, db_column="room_number")
    building = models.ForeignKey(
        Building,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rooms",
        db_column="building_id",
    )
    floor_number = models.IntegerField(db_column="floor_number")
    capacity = models.IntegerField(db_column="capacity")
    max_beds = models.IntegerField(null=True, blank=True, db_column="max_beds")
    area_m2 = models.DecimalField(max_digits=5, decimal_places=1, db_column="area_m2")
    bathrooms = models.IntegerField(null=True, blank=True, db_column="bathrooms")
    room_type = models.ForeignKey(
        RoomType,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rooms",
        db_column="room_type_id",
    )
    room_status = models.ForeignKey(
        RoomStatus,
        on_delete=models.RESTRICT,
        null=True,
        blank=True,
        related_name="rooms",
        db_column="room_status_id",
    )
    websites_price_per_night = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        db_column="websites_price_per_night",
    )
    is_available = models.BooleanField(default=True, db_column="is_available")
    activation_date = models.DateTimeField(null=True, blank=True, db_column="activation_date")
    deactivation_date = models.DateTimeField(null=True, blank=True, db_column="deactivation_date")
    created_at = models.DateTimeField(auto_now_add=True, db_column="created_at")
    updated_at = models.DateTimeField(auto_now=True, db_column="updated_at")

    class Meta:
        db_table = "rooms"
        ordering = ["floor_number", "room_number"]
        indexes = [
            models.Index(fields=["room_type_id"], name="idx_rooms_room_type"),
            models.Index(fields=["room_status_id"], name="idx_rooms_room_status"),
            models.Index(
                fields=["is_available", "websites_price_per_night", "floor_number", "room_number"],
                name="idx_rooms_featured_home",
            ),
        ]

    def __str__(self):
        return f"Room {self.room_number}"

    @property
    def price_per_night(self):
        return self.websites_price_per_night

    @property
    def status(self):
        """Compat: legacy CharField status → FK room_status.status."""
        if self.room_status_id and self.room_status:
            return self.room_status.status
        return "available"

    def is_available_for(self, check_in, check_out, exclude_reservation_id=None):
        """If *exclude_reservation_id* is set, ignore that reservation (e.g. admin editing dates)."""
        from apps.bookings.models import Reservation

        if (self.status or "").lower() == "maintenance":
            return False
        qs = Reservation.objects.filter(
            room=self,
            canceled=False,
        ).filter(
            check_in__lt=check_out,
            check_out__gt=check_in,
        ).exclude(
            hold=True,
        )
        if exclude_reservation_id is not None:
            qs = qs.exclude(pk=exclude_reservation_id)
        return not qs.exists()


class RoomImage(models.Model):
    """public.room_images"""

    id = models.BigAutoField(primary_key=True)
    room = models.ForeignKey(
        Room,
        on_delete=models.CASCADE,
        related_name="images",
        db_column="room_id",
    )
    image_url = models.CharField(max_length=500, db_column="image_url")
    image_order = models.IntegerField(default=0, db_column="image_order")
    is_primary = models.BooleanField(default=False, db_column="is_primary")

    class Meta:
        db_table = "room_images"
        ordering = ["image_order", "id"]
        indexes = [
            models.Index(fields=["room_id"], name="idx_room_images_room_id"),
        ]

    def __str__(self):
        return f"Image {self.pk} for room {self.room_id}"


class Amenity(models.Model):
    """Admin-managed catalog; optional ``platform_flag`` maps to ``room_platforms`` boolean columns."""

    id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=64, unique=True)
    description = models.TextField(blank=True, null=True)
    platform_flag = models.CharField(max_length=64, blank=True, null=True, db_index=True)
    sort_order = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = True
        db_table = "amenity"
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name


class RoomAmenity(models.Model):
    """Not present in new_schema — unmanaged placeholder."""

    id = models.BigAutoField(primary_key=True)
    room = models.ForeignKey(Room, on_delete=models.DO_NOTHING, db_column="room_id")
    amenity = models.ForeignKey(Amenity, on_delete=models.DO_NOTHING, db_column="amenity_id")

    class Meta:
        managed = False
        db_table = "room_amenity"
