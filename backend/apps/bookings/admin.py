from django.contrib import admin
from .models import Booking, BookingHold, Review


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("booking_reference", "room", "user", "check_in_date", "check_out_date", "total_price", "payment_status", "booking_status")
    list_filter = ("payment_status", "booking_status")
    search_fields = ("booking_reference", "guest_name", "guest_email", "external_gateway_ref")
    date_hierarchy = "check_in_date"
    readonly_fields = ("uuid", "booking_reference", "created_at", "updated_at")
    raw_id_fields = ("user", "room")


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
