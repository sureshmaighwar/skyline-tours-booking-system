"""
Accounts — aligned with public.user_types and public.users (new_schema.sql).

DB stores display labels in user_types.type (e.g. "Super Admin"). The API uses
slug values from UserRole; see DISPLAY_TO_ROLE_SLUG / ROLE_SLUG_TO_DISPLAY.

Optional one-time bridge (password_hash, username, is_active, is_verified on users):
  database/bridge_users_for_django_auth.sql
"""
from django.conf import settings
from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.hashers import (
    check_password as django_check_password,
    is_password_usable,
    make_password,
)
from django.db import models
from django.utils.crypto import salted_hmac

from apps.accounts.phone_normalizer import normalize_phone_for_storage


class UserRole(models.TextChoices):
    SUPER_ADMIN = "super_admin", "Super Admin"
    MANAGER = "manager", "Manager"
    RECEPTIONIST = "receptionist", "Receptionist"
    MAINTENANCE = "maintenance", "Maintenance"
    STAFF = "staff", "Staff"
    HOUSEKEEPING = "housekeeping", "Housekeeping"
    CUSTOMER = "customer", "Customer"


class AuthProvider(models.TextChoices):
    EMAIL = "email", "Email"
    GOOGLE = "google", "Google"
    FACEBOOK = "facebook", "Facebook"
    BOOKING_COM = "booking_com", "Booking.com"


# Values stored in PostgreSQL user_types.type (new_schema seed data)
DISPLAY_TO_ROLE_SLUG = {
    "Super Admin": UserRole.SUPER_ADMIN.value,
    "Manager": UserRole.MANAGER.value,
    "Receptionist": UserRole.RECEPTIONIST.value,
    "Customer": UserRole.CUSTOMER.value,
    "Staff": UserRole.STAFF.value,
    "Housekeeping": UserRole.HOUSEKEEPING.value,
    "Maintenance": UserRole.MAINTENANCE.value,
}

ROLE_SLUG_TO_DISPLAY = {v: k for k, v in DISPLAY_TO_ROLE_SLUG.items()}

STAFF_ROLE_TYPES = frozenset(
    {
        UserRole.SUPER_ADMIN.value,
        UserRole.MANAGER.value,
        UserRole.RECEPTIONIST.value,
        UserRole.MAINTENANCE.value,
        UserRole.STAFF.value,
        UserRole.HOUSEKEEPING.value,
    }
)


def role_slug_from_db_type(display: str | None) -> str:
    if not display:
        return UserRole.CUSTOMER.value
    return DISPLAY_TO_ROLE_SLUG.get(display, display.lower().replace(" ", "_"))


class UserType(models.Model):
    """public.user_types — id, type (display label)."""

    id = models.BigAutoField(primary_key=True)
    type = models.CharField(max_length=50, unique=True, db_column="type")

    class Meta:
        db_table = "user_types"

    def __str__(self):
        return self.type


class UserManager(BaseUserManager):
    """Custom user manager — email is the natural login; username mirrors email after bridge."""

    def create_user(self, username=None, email=None, password=None, role=None, **extra_fields):
        email = email or extra_fields.pop("email", None)
        username = username or extra_fields.pop("username", None)
        if not email:
            raise ValueError("The email must be set")
        email = self.normalize_email(email)
        username = username or email
        for k in ("is_staff", "is_superuser", "auth_provider", "role"):
            extra_fields.pop(k, None)
        role_val = role.value if isinstance(role, UserRole) else (role or UserRole.CUSTOMER.value)
        if isinstance(role_val, UserRole):
            role_val = role_val.value
        display = ROLE_SLUG_TO_DISPLAY.get(role_val, "Customer")
        user_type, _ = UserType.objects.get_or_create(type=display)
        user = self.model(username=username, email=email, user_type=user_type, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_active", True)
        return self.create_user(
            email=email, password=password, role=UserRole.SUPER_ADMIN, **extra_fields
        )


class User(models.Model):
    """
    public.users (new_schema) + optional bridge columns for Django auth:
    password_hash, username, is_active, is_verified.
    """

    id = models.BigAutoField(primary_key=True)
    username = models.CharField(max_length=150, unique=True, db_column="username")
    email = models.EmailField(max_length=255, unique=True, db_column="email")
    password_hash = models.CharField(
        max_length=128, default="", db_column="password_hash"
    )
    user_type = models.ForeignKey(
        UserType,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
        db_column="user_type_id",
    )
    first_name = models.CharField(max_length=100, db_column="firstname", default="")
    middle_name = models.CharField(
        max_length=100, blank=True, null=True, db_column="middlename"
    )
    last_name = models.CharField(max_length=100, db_column="lastname", default="")
    nationality = models.CharField(
        max_length=100, blank=True, null=True, db_column="nationality"
    )
    preferred_language = models.CharField(
        max_length=10, default="en", db_column="preferred_language"
    )
    phone = models.CharField(max_length=20, blank=True, null=True, db_column="mobile")
    created_at = models.DateTimeField(auto_now_add=True, db_column="creationdate")
    is_active = models.BooleanField(default=True, db_column="is_active")
    is_verified = models.BooleanField(default=False, db_column="is_verified")
    auth_provider = models.CharField(
        max_length=20,
        choices=AuthProvider.choices,
        default=AuthProvider.EMAIL.value,
        db_column="auth_provider",
    )
    product_announcement_opt_in = models.BooleanField(
        default=False,
        db_column="product_announcement_opt_in",
        help_text="User opted in to rare product / maintenance emails (separate from booking transactional mail).",
    )

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        db_table = "users"
        verbose_name = "User"
        verbose_name_plural = "Users"

    def __str__(self):
        return self.email or self.username

    @property
    def role(self) -> str:
        if self.user_type_id:
            return role_slug_from_db_type(self.user_type.type)
        return UserRole.CUSTOMER.value

    @property
    def is_staff(self) -> bool:
        return self.role in STAFF_ROLE_TYPES

    @property
    def is_superuser(self) -> bool:
        return self.role == UserRole.SUPER_ADMIN.value

    def has_perm(self, perm, obj=None):
        return bool(self.is_superuser)

    def has_module_perms(self, app_label):
        return bool(self.is_superuser)

    def get_role_display(self):
        return dict(UserRole.choices).get(self.role, self.role)

    @property
    def date_joined(self):
        return self.created_at

    def set_password(self, raw_password):
        self.password_hash = make_password(raw_password)

    def check_password(self, raw_password):
        def setter(raw_password):
            self.set_password(raw_password)
            self.save(update_fields=["password_hash"])

        return django_check_password(raw_password, self.password_hash, setter)

    def set_unusable_password(self):
        self.password_hash = make_password(None)

    def has_usable_password(self):
        return is_password_usable(self.password_hash)

    def get_session_auth_hash(self):
        key_salt = "django.contrib.auth.models.AbstractBaseUser.get_session_auth_hash"
        return salted_hmac(
            key_salt,
            self.password_hash,
            algorithm="sha256",
        ).hexdigest()

    @property
    def is_anonymous(self):
        return False

    @property
    def is_authenticated(self):
        return True

    def get_username(self):
        return getattr(self, self.USERNAME_FIELD)

    def save(self, *args, **kwargs):
        # DB check: mobile IS NULL OR E.164 (+ and 10–15 digits). Empty string violates the constraint.
        if self.phone is not None and not str(self.phone).strip():
            self.phone = None
        if self.phone and str(self.phone).strip():
            self.phone = normalize_phone_for_storage(self.phone, self.nationality)
        super().save(*args, **kwargs)

    def get_full_name(self):
        parts = [self.first_name or "", self.middle_name or "", self.last_name or ""]
        return " ".join(p for p in parts if p).strip()

    def set_role(self, role_value):
        rv = role_value.value if isinstance(role_value, UserRole) else role_value
        display = ROLE_SLUG_TO_DISPLAY.get(rv, "Customer")
        ut, _ = UserType.objects.get_or_create(type=display)
        self.user_type = ut


class OAuthLoginLog(models.Model):
    """Audit log for Google/Facebook OAuth attempts (security monitoring)."""

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="oauth_login_logs",
    )
    provider = models.CharField(max_length=20)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(null=True, blank=True)
    success = models.BooleanField(default=False)
    error_message = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "oauth_login_logs"
        indexes = [
            models.Index(fields=["user", "created_at"], name="oauth_login_user_created_idx"),
            models.Index(
                fields=["provider", "success", "created_at"],
                name="oauth_login_prv_succ_c_idx",
            ),
        ]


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
