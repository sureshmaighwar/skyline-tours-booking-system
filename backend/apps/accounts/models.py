"""
Accounts app models - Custom User with roles and auth provider.
"""
import uuid
from django.db import models
from django.conf import settings
from django.contrib.auth.models import AbstractUser


# Role choices for staff and customers
class UserRole(models.TextChoices):
    SUPER_ADMIN = "super_admin", "Super Admin"
    MANAGER = "manager", "Manager"
    RECEPTIONIST = "receptionist", "Receptionist"
    MAINTENANCE = "maintenance", "Maintenance"
    CUSTOMER = "customer", "Customer"


# How the user signed up / authenticates
class AuthProvider(models.TextChoices):
    EMAIL = "email", "Email"
    GOOGLE = "google", "Google"
    FACEBOOK = "facebook", "Facebook"


class User(AbstractUser):
    """
    Custom user for Skyline Tours.
    uuid is the public/API identifier; id is internal for compatibility.
    """
    # Public UUID for API; id remains BigAuto for DB compatibility with existing migrations
    uuid = models.UUIDField(unique=True, default=uuid.uuid4, editable=False, db_index=True)
    phone = models.CharField(max_length=20, blank=True)
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.CUSTOMER,
    )
    auth_provider = models.CharField(
        max_length=20,
        choices=AuthProvider.choices,
        default=AuthProvider.EMAIL,
    )
    is_verified = models.BooleanField(default=False)
    date_of_birth = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "accounts_user"
        verbose_name = "User"
        verbose_name_plural = "Users"

    def __str__(self):
        return self.email or self.username


class EmailVerificationToken(models.Model):
    """Token for email verification on registration."""
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="email_verification_token",
    )
    token = models.CharField(max_length=64, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "accounts_emailverificationtoken"


class PasswordResetToken(models.Model):
    """Token for password reset (one-time use)."""
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="password_reset_tokens",
    )
    token = models.CharField(max_length=64, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    used = models.BooleanField(default=False)

    class Meta:
        db_table = "accounts_passwordresettoken"
