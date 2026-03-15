from django.contrib import admin
from .models import ContactSubmission, FAQ


@admin.register(ContactSubmission)
class ContactSubmissionAdmin(admin.ModelAdmin):
    list_display = ("email", "name", "subject", "created_at", "read_at")
    list_filter = ("subject", "created_at")
    search_fields = ("name", "email", "message")
    readonly_fields = ("name", "email", "phone", "subject", "message", "attachment", "created_at")
    date_hierarchy = "created_at"


@admin.register(FAQ)
class FAQAdmin(admin.ModelAdmin):
    list_display = ("question", "category", "order", "is_active", "updated_at")
    list_filter = ("is_active", "category")
    search_fields = ("question", "answer")
    list_editable = ("order", "is_active")
