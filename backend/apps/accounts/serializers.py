"""
DRF serializers for accounts app.
"""
from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password

from .models import UserRole, AuthProvider
from .validators import validate_password_strength

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Read/write serializer for User (excludes password). API uses uuid as id."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    auth_provider_display = serializers.CharField(source="get_auth_provider_display", read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "phone",
            "role",
            "role_display",
            "auth_provider",
            "auth_provider_display",
            "is_verified",
            "is_active",
            "is_staff",
            "date_joined",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "date_joined", "created_at", "updated_at", "is_verified"]


class UserCreateSerializer(serializers.ModelSerializer):
    """Registration: create user with email/password."""
    password = serializers.CharField(
        write_only=True,
        min_length=8,
        validators=[validate_password, validate_password_strength],
    )
    password_confirm = serializers.CharField(write_only=True)
    name = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            "username",
            "email",
            "password",
            "password_confirm",
            "name",
            "first_name",
            "last_name",
            "phone",
            "role",
        ]

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value.lower()

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password_confirm"):
            raise serializers.ValidationError({"password_confirm": "Passwords do not match."})
        name = attrs.pop("name", None) or ""
        if name and not (attrs.get("first_name") or attrs.get("last_name")):
            parts = name.strip().split(None, 1)
            attrs["first_name"] = parts[0] if parts else ""
            attrs["last_name"] = parts[1] if len(parts) > 1 else ""
        attrs.setdefault("role", UserRole.CUSTOMER)
        attrs["auth_provider"] = AuthProvider.EMAIL
        return attrs

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            first_name=validated_data.get("first_name", ""),
            last_name=validated_data.get("last_name", ""),
            phone=validated_data.get("phone", ""),
            role=validated_data.get("role", UserRole.CUSTOMER),
            auth_provider=AuthProvider.EMAIL,
        )
        return user


class LoginSerializer(serializers.Serializer):
    """Email/password login."""
    email = serializers.EmailField(write_only=True)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})


class PasswordResetRequestSerializer(serializers.Serializer):
    """Request password reset - send token to email."""
    email = serializers.EmailField()


# Alias for prompt compatibility
PasswordResetSerializer = PasswordResetRequestSerializer


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Confirm password reset with token."""
    token = serializers.CharField()
    new_password = serializers.CharField(
        min_length=8,
        validators=[validate_password, validate_password_strength],
    )
    new_password_confirm = serializers.CharField()

    def validate(self, attrs):
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError({"new_password_confirm": "Passwords do not match."})
        return attrs


class EmailVerificationSerializer(serializers.Serializer):
    """Verify email with token from link."""
    token = serializers.CharField()


class ChangePasswordSerializer(serializers.Serializer):
    """Change password for authenticated user."""
    current_password = serializers.CharField(write_only=True, style={"input_type": "password"})
    new_password = serializers.CharField(
        write_only=True,
        min_length=8,
        validators=[validate_password, validate_password_strength],
    )
    new_password_confirm = serializers.CharField(write_only=True)

    def validate_current_password(self, value):
        user = self.context.get("request").user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError(
                {"new_password_confirm": "New passwords do not match."}
            )
        return attrs
