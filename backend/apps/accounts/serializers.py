"""
DRF serializers for accounts app — User aligned with public.users (new_schema).

API field names match DB columns where practical: firstname, lastname, mobile,
creationdate; ORM still uses first_name, phone, created_at via source= mapping.
"""
import re

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import AuthProvider, UserRole, role_slug_from_db_type
from .phone_normalizer import region_from_nationality, validate_phone_number
from .validators import validate_password_strength

User = get_user_model()

_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
_ALLOWED_LANGUAGES = frozenset({"en", "ar", "ur", "fr", "de"})


def user_auth_dict(user):
    """Compact user payload for JWT login/register/OAuth responses."""
    ap = getattr(user, "auth_provider", None) or AuthProvider.EMAIL.value
    return {
        "id": user.pk,
        "email": user.email,
        "firstname": user.first_name or "",
        "middlename": user.middle_name or "",
        "lastname": user.last_name or "",
        "mobile": user.phone or "",
        "user_type": role_slug_from_db_type(
            user.user_type.type if user.user_type_id else None
        ),
        "auth_provider": ap,
        "is_verified": bool(getattr(user, "is_verified", False)),
    }


class UserSerializer(serializers.ModelSerializer):
    """Read/write serializer for User (excludes password). API uses integer id."""
    id = serializers.IntegerField(read_only=True)
    role = serializers.CharField(read_only=True)
    auth_provider = serializers.SerializerMethodField()
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    auth_provider_display = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField(read_only=True)
    email_verified = serializers.SerializerMethodField(read_only=True)
    phone_verified = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "name",
            "phone",
            "role",
            "role_display",
            "auth_provider",
            "auth_provider_display",
            "is_verified",
            "email_verified",
            "phone_verified",
            "is_active",
            "is_staff",
            "date_joined",
            "created_at",
        ]
        read_only_fields = [
            "id", "date_joined", "created_at",
            "is_verified", "email_verified", "phone_verified", "name",
            "role", "auth_provider", "is_staff",
        ]

    def get_auth_provider(self, obj):
        v = getattr(obj, "auth_provider", None) or AuthProvider.EMAIL.value
        return v

    def get_auth_provider_display(self, obj):
        v = getattr(obj, "auth_provider", None) or AuthProvider.EMAIL.value
        return dict(AuthProvider.choices).get(v, v)

    def get_name(self, obj):
        parts = [obj.first_name or "", obj.last_name or ""]
        return " ".join(p for p in parts if p).strip() or None

    def get_email_verified(self, obj):
        return getattr(obj, "is_verified", False)

    def get_phone_verified(self, obj):
        return bool(getattr(obj, "phone", None) and str(obj.phone).strip())

    def to_internal_value(self, data):
        """Allow 'name' on update: split into first_name, last_name."""
        if isinstance(data, dict) and "name" in data:
            data = dict(data)
            name = (data.pop("name") or "").strip()
            if name and not (data.get("first_name") or data.get("last_name")):
                parts = name.split(None, 1)
                data["first_name"] = parts[0] if parts else ""
                data["last_name"] = parts[1] if len(parts) > 1 else ""
        return super().to_internal_value(data)


class RegisterSerializer(serializers.ModelSerializer):
    """Registration — API uses DB-style names (firstname, mobile, …)."""

    password = serializers.CharField(
        write_only=True,
        min_length=8,
        style={"input_type": "password"},
        validators=[validate_password, validate_password_strength],
    )
    password_confirm = serializers.CharField(
        write_only=True,
        min_length=8,
        style={"input_type": "password"},
    )
    firstname = serializers.CharField(source="first_name", max_length=100)
    middlename = serializers.CharField(
        source="middle_name",
        max_length=100,
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    lastname = serializers.CharField(source="last_name", max_length=100)
    mobile = serializers.CharField(
        source="phone",
        max_length=20,
        required=False,
        allow_blank=True,
        default="",
    )
    username = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=True,
        write_only=True,
    )
    role = serializers.ChoiceField(
        choices=UserRole.choices,
        default=UserRole.CUSTOMER,
        write_only=True,
    )
    auth_provider = serializers.HiddenField(default=AuthProvider.EMAIL)
    product_announcement_opt_in = serializers.BooleanField(
        required=False,
        default=False,
        help_text="Opt in to rare product / maintenance emails (not booking confirmations).",
    )

    class Meta:
        model = User
        fields = [
            "id",
            "firstname",
            "middlename",
            "lastname",
            "email",
            "nationality",
            "preferred_language",
            "mobile",
            "password",
            "password_confirm",
            "username",
            "role",
            "auth_provider",
            "product_announcement_opt_in",
        ]
        extra_kwargs = {
            "id": {"read_only": True},
            "nationality": {"required": False, "allow_blank": True},
            "preferred_language": {"required": False, "default": "en"},
            "email": {},
        }

    def to_internal_value(self, data):
        """Accept legacy keys first_name / last_name / phone alongside new names."""
        if isinstance(data, dict):
            data = dict(data)
            if data.get("first_name") is not None and "firstname" not in data:
                data["firstname"] = data["first_name"]
            if data.get("last_name") is not None and "lastname" not in data:
                data["lastname"] = data["last_name"]
            if data.get("phone") is not None and "mobile" not in data:
                data["mobile"] = data["phone"]
        return super().to_internal_value(data)

    def validate_email(self, value):
        v = (value or "").strip().lower()
        if not _EMAIL_RE.match(v):
            raise serializers.ValidationError("Invalid email format.")
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return v

    def validate_username(self, value):
        if not (value or "").strip():
            return value
        if User.objects.filter(username__iexact=value.strip()).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value.strip()

    def validate_preferred_language(self, value):
        v = (value or "en").strip() or "en"
        if v not in _ALLOWED_LANGUAGES:
            raise serializers.ValidationError(
                f"Language must be one of: {sorted(_ALLOWED_LANGUAGES)}"
            )
        return v

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password_confirm"):
            raise serializers.ValidationError(
                {"password_confirm": "Passwords do not match."}
            )
        mobile = (attrs.get("phone") or "").strip()
        if mobile:
            reg = region_from_nationality((attrs.get("nationality") or "").strip())
            ok, norm, err = validate_phone_number(mobile, reg)
            if not ok:
                raise serializers.ValidationError(
                    {"mobile": (err or "Invalid mobile number. Use E.164 (e.g. +201004911165).")}
                )
            norm_val = (norm or "").strip()
            attrs["phone"] = norm_val
            if norm_val and User.objects.filter(phone=norm_val).exists():
                raise serializers.ValidationError(
                    {
                        "mobile": "An account with this phone number already exists. Please sign in or use a different number."
                    }
                )
        attrs.pop("auth_provider", None)
        attrs.setdefault("role", UserRole.CUSTOMER)
        return attrs

    def create(self, validated_data):
        role = validated_data.pop("role", UserRole.CUSTOMER)
        password = validated_data.pop("password")
        email = validated_data["email"]
        username = (validated_data.pop("username", None) or "").strip() or email
        validated_data.pop("auth_provider", None)
        prod_ann = bool(validated_data.pop("product_announcement_opt_in", False))
        return User.objects.create_user(
            username=username,
            email=email,
            password=password,
            role=role,
            first_name=validated_data.get("first_name", ""),
            middle_name=validated_data.get("middle_name") or None,
            last_name=validated_data.get("last_name", ""),
            phone=(validated_data.get("phone") or "").strip(),
            nationality=validated_data.get("nationality") or None,
            preferred_language=validated_data.get("preferred_language", "en"),
            product_announcement_opt_in=prod_ann,
        )


class UserCreateSerializer(RegisterSerializer):
    """Backward compatibility alias for RegisterSerializer."""

    def to_internal_value(self, data):
        if isinstance(data, dict):
            data = dict(data)
            name = (data.pop("name", None) or "").strip()
            if name and not (data.get("firstname") or data.get("first_name")):
                parts = name.split(None, 1)
                if "firstname" not in data and "first_name" not in data:
                    data["firstname"] = parts[0] if parts else ""
                if "lastname" not in data and "last_name" not in data:
                    data["lastname"] = parts[1] if len(parts) > 1 else ""
        return super().to_internal_value(data)


class LoginSerializer(serializers.Serializer):
    """Email + password; validated user returned for JWT issuance."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        request = self.context.get("request")
        email = (attrs.get("email") or "").strip().lower()
        password = attrs.get("password")
        user = authenticate(request, email=email, password=password)
        if not user:
            raise serializers.ValidationError(
                {"error": "Invalid email or password."}
            )
        if not user.is_active:
            raise serializers.ValidationError({"error": "Account is deactivated."})
        attrs["user"] = user
        attrs["email_normalized"] = email
        return attrs


class ProfileSerializer(serializers.ModelSerializer):
    """GET/PUT profile — DB-aligned API names; user_type is API slug."""

    firstname = serializers.CharField(
        source="first_name", max_length=100, required=False, allow_blank=True
    )
    middlename = serializers.CharField(
        source="middle_name",
        max_length=100,
        required=False,
        allow_blank=True,
        allow_null=True,
    )
    lastname = serializers.CharField(
        source="last_name", max_length=100, required=False, allow_blank=True
    )
    mobile = serializers.CharField(
        source="phone",
        max_length=20,
        required=False,
        allow_blank=True,
    )
    creationdate = serializers.DateTimeField(source="created_at", read_only=True)
    user_type = serializers.SerializerMethodField()
    product_announcement_opt_in = serializers.BooleanField(required=False)

    class Meta:
        model = User
        fields = [
            "id",
            "firstname",
            "middlename",
            "lastname",
            "email",
            "nationality",
            "preferred_language",
            "mobile",
            "user_type",
            "creationdate",
            "is_verified",
            "product_announcement_opt_in",
        ]
        read_only_fields = ["id", "email", "creationdate", "is_verified", "user_type"]
        extra_kwargs = {
            "nationality": {"required": False, "allow_blank": True},
            "preferred_language": {"required": False},
        }

    def get_user_type(self, obj):
        return role_slug_from_db_type(
            obj.user_type.type if obj.user_type_id else None
        )

    def validate_preferred_language(self, value):
        v = (value or "en").strip() or "en"
        if v not in _ALLOWED_LANGUAGES:
            raise serializers.ValidationError(
                f"Language must be one of: {sorted(_ALLOWED_LANGUAGES)}"
            )
        return v

    def validate_mobile(self, value):
        v = (value or "").strip()
        if not v:
            return v
        inst = getattr(self, "instance", None)
        nat = None
        init = getattr(self, "initial_data", None)
        if isinstance(init, dict) and init.get("nationality") is not None:
            nat = str(init.get("nationality") or "").strip()
        if not nat and inst:
            nat = getattr(inst, "nationality", None)
        reg = region_from_nationality(nat)
        ok, norm, err = validate_phone_number(v, reg)
        if not ok:
            raise serializers.ValidationError(
                err or "Invalid mobile number. Use E.164 (e.g. +201004911165)."
            )
        return norm or v


class PasswordResetRequestSerializer(serializers.Serializer):
    """Request password reset - send token to email."""
    email = serializers.EmailField()


# Alias for prompt compatibility
PasswordResetSerializer = PasswordResetRequestSerializer


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Confirm password reset with token. Accepts 'password' or 'new_password' for frontend compatibility."""
    token = serializers.CharField()
    new_password = serializers.CharField(
        required=False,
        min_length=8,
        validators=[validate_password, validate_password_strength],
    )
    new_password_confirm = serializers.CharField(required=False)
    password = serializers.CharField(required=False, min_length=8)

    def validate(self, attrs):
        password = attrs.get("password")
        new_password = attrs.get("new_password")
        if password and not new_password:
            validate_password(password)
            validate_password_strength(password)
            attrs["new_password"] = password
            attrs["new_password_confirm"] = password
        new_password = attrs.get("new_password")
        new_password_confirm = attrs.get("new_password_confirm")
        if not new_password:
            raise serializers.ValidationError({"new_password": "New password is required."})
        if new_password != new_password_confirm:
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
