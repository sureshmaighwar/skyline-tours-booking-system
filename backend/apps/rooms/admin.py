from django.contrib import admin

from .models import RoomType, Amenity, Room


@admin.register(RoomType)
class RoomTypeAdmin(admin.ModelAdmin):
    list_display = ("id", "type")
    search_fields = ("type",)


@admin.register(Amenity)
class AmenityAdmin(admin.ModelAdmin):
    list_display = ("id", "name")
    search_fields = ("name",)


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display = (
        "room_number",
        "room_name",
        "room_type",
        "room_status",
        "floor_number",
        "capacity",
        "websites_price_per_night",
        "is_available",
    )
    list_filter = ("room_status", "room_type", "floor_number")
    search_fields = ("room_number", "room_name")
