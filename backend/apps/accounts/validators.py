"""
Custom password validators - strength (min 8, upper, lower, number, special).
"""
import re
from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _


def validate_password_strength(password):
    """
    Enforce: min 8 chars, at least one uppercase, one lowercase, one digit, one special.
    """
    if len(password) < 8:
        raise ValidationError(
            _("Password must be at least 8 characters long."),
            code="password_too_short",
        )
    if not re.search(r"[A-Z]", password):
        raise ValidationError(
            _("Password must contain at least one uppercase letter."),
            code="password_no_upper",
        )
    if not re.search(r"[a-z]", password):
        raise ValidationError(
            _("Password must contain at least one lowercase letter."),
            code="password_no_lower",
        )
    if not re.search(r"\d", password):
        raise ValidationError(
            _("Password must contain at least one number."),
            code="password_no_digit",
        )
    # Keep in sync with mobile password checklist / zod ``passwordStrong`` (incl. `` ` `` and ~).
    if not re.search(r"[!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>\/?`~]", password):
        raise ValidationError(
            _("Password must contain at least one special character."),
            code="password_no_special",
        )
    return password


class PasswordStrengthValidator:
    """Django AUTH_PASSWORD_VALIDATORS entry: validate_password_strength."""

    def validate(self, password, user=None):
        validate_password_strength(password)

    def get_help_text(self):
        return _(
            "Password must be at least 8 characters and contain "
            "uppercase, lowercase, a number, and a special character."
        )
