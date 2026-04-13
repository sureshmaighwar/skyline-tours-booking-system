from django.contrib import admin

from .models import User, UserType, EmailVerificationToken, OAuthLoginLog, PasswordResetToken


@admin.register(UserType)
class UserTypeAdmin(admin.ModelAdmin):
    list_display = ["id", "type"]


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ["username", "email", "user_type", "is_verified", "is_active", "created_at"]
    list_filter = ["is_active", "is_verified", "user_type"]
    search_fields = ["email", "username", "first_name", "last_name", "phone"]
    ordering = ["-created_at"]
    fieldsets = (
        (None, {"fields": ("username", "password_hash")}),
        ("Profile", {"fields": ("email", "first_name", "last_name", "phone", "user_type")}),
        ("Status", {"fields": ("is_active", "is_verified")}),
        ("Timestamps", {"fields": ("created_at",)}),
    )
    readonly_fields = ["created_at", "password_hash"]


@admin.register(EmailVerificationToken)
class EmailVerificationTokenAdmin(admin.ModelAdmin):
    list_display = ["user", "token", "created_at"]
    raw_id_fields = ["user"]


@admin.register(PasswordResetToken)
class PasswordResetTokenAdmin(admin.ModelAdmin):
    list_display = ["user", "token", "created_at", "used"]
    list_filter = ["used"]
    raw_id_fields = ["user"]


@admin.register(OAuthLoginLog)
class OAuthLoginLogAdmin(admin.ModelAdmin):
    list_display = ["id", "provider", "success", "ip_address", "user", "created_at"]
    list_filter = ["provider", "success"]
    search_fields = ["user__email", "ip_address"]
    readonly_fields = ["provider", "user", "ip_address", "user_agent", "success", "error_message", "created_at"]
    ordering = ["-created_at"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser
