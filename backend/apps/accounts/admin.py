from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User, EmailVerificationToken, PasswordResetToken


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ["email", "username", "role", "auth_provider", "is_verified", "is_staff", "is_active"]
    list_filter = ["role", "auth_provider", "is_verified", "is_staff"]
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    ordering = ["-date_joined"]
    fieldsets = BaseUserAdmin.fieldsets + (
        ("Skyline", {"fields": ("phone", "role", "auth_provider", "is_verified", "created_at", "updated_at")}),
    )
    readonly_fields = ["created_at", "updated_at"]


@admin.register(EmailVerificationToken)
class EmailVerificationTokenAdmin(admin.ModelAdmin):
    list_display = ["user", "token", "created_at"]
    raw_id_fields = ["user"]


@admin.register(PasswordResetToken)
class PasswordResetTokenAdmin(admin.ModelAdmin):
    list_display = ["user", "token", "created_at", "used"]
    list_filter = ["used"]
    raw_id_fields = ["user"]
