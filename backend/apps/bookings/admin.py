from django.contrib import admin

from .models import Booking, BookingHold, Review, Platform, OtaRoomMapping


# RoomPlatform has a composite primary key (room_id, platform_id). Django admin cannot
# register such models (ImproperlyConfigured). Manage junction rows via API or raw SQL / DB tool.


@admin.register(Platform)
class PlatformAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "commission_rate")
    search_fields = ("name",)


@admin.register(OtaRoomMapping)
class OtaRoomMappingAdmin(admin.ModelAdmin):
    list_display = ("id", "platform", "match_substring", "room", "priority")
    list_filter = ("platform",)
    search_fields = ("match_substring", "room__room_number")
    raw_id_fields = ("room",)


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "room",
        "user",
        "ota_source",
        "ota_reservation_id",
        "check_in",
        "check_out",
        "total_payment",
        "actually_paid",
        "canceled",
        "confirmed",
        "hold",
    )
    list_filter = ("canceled", "confirmed", "hold", "ota_source")
    search_fields = ("user__email", "user__username", "ota_reservation_id", "notes")
    date_hierarchy = "check_in"
    raw_id_fields = ("user", "room", "platform")


@admin.register(BookingHold)
class BookingHoldAdmin(admin.ModelAdmin):
    list_display = ("id", "room", "user", "expires_at", "is_active", "created_at")
    list_filter = ("is_active",)
    raw_id_fields = ("room", "user")


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("id", "booking", "rating", "verified", "created_at")
    list_filter = ("verified", "rating")
    raw_id_fields = ("booking",)
