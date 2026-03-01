from django.contrib import admin
from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("transaction_id", "booking", "amount", "payment_method", "status", "created_at")
    list_filter = ("status", "payment_method")
    search_fields = ("transaction_id", "booking__booking_reference")
    readonly_fields = ("uuid", "transaction_id", "gateway_response", "created_at", "updated_at")
