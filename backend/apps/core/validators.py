"""
Security validators: file upload (size, type), string sanitization.
"""
import os
import re

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile

# 5MB
MAX_UPLOAD_SIZE = 5 * 1024 * 1024

# Control chars that should not appear in text inputs
_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def strip_null_bytes(value: str) -> str:
    """Remove NUL bytes (and other C0 controls except tab/newline) from user-supplied strings."""
    if not value or not isinstance(value, str):
        return value
    return _CTRL_RE.sub("", value.replace("\x00", ""))


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"}
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"}


def validate_file_upload(file: UploadedFile, max_size: int = MAX_UPLOAD_SIZE, image_only: bool = True):
    """
    Validate uploaded file: size and (optionally) image type.
    Raises ValidationError if invalid.
    """
    if file.size > max_size:
        raise ValidationError(f"File size must not exceed {max_size // (1024*1024)} MB.")
    if image_only:
        content_type = getattr(file, "content_type", "") or ""
        ext = os.path.splitext(getattr(file, "name", ""))[1].lower()
        if content_type not in ALLOWED_IMAGE_TYPES and ext not in ALLOWED_IMAGE_EXTENSIONS:
            raise ValidationError(
                "Invalid file type. Allowed: JPEG, PNG, GIF, WebP, SVG."
            )
