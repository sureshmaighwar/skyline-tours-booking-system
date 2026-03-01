from django.contrib import admin
from .models import RoomType, Amenity, Room


@admin.register(RoomType)
class RoomTypeAdmin(admin.ModelAdmin):
    list_display = ("code", "name")
    search_fields = ("code", "name")


@admin.register(Amenity)
class AmenityAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "icon")
    search_fields = ("code", "name")


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display = ("room_number", "room_type", "floor_number", "price_per_night", "status", "max_occupancy")
    list_filter = ("status", "room_type", "floor_number")
    search_fields = ("room_number", "description", "bed_type")
    filter_horizontal = ("amenities",)
    readonly_fields = ("uuid", "created_at", "updated_at")
    fieldsets = (
        (None, {"fields": ("uuid", "room_number", "room_type", "status", "floor_number", "max_occupancy")}),
        ("Details", {"fields": ("bed_type", "bed_size", "room_size_sqft", "price_per_night", "description", "images", "amenities")}),
        ("Legacy", {"fields": ("name", "capacity", "is_available"), "classes": ("collapse",)}),
        ("Timestamps", {"fields": ("created_at", "updated_at")}),
    )
