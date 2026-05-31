"""
Normalize room image URLs for storage and API responses.

Admin uploads previously stored absolute dev URLs (http://127.0.0.1:8000/media/...)
which the customer app blocked. We persist and return /media/... paths when possible.
"""
from __future__ import annotations

from urllib.parse import urlparse

from django.conf import settings


def _media_url_prefix() -> str:
    media = (settings.MEDIA_URL or "/media/").strip()
    if not media.startswith("/"):
        media = "/" + media
    if not media.endswith("/"):
        media += "/"
    return media


def normalize_room_image_url(raw: str | None) -> str:
    """
    Return a stable URL for room_images.image_url (max 500 chars).
    - /media/... paths unchanged
    - Absolute URLs pointing at our media path → relative /media/...
    - Other https URLs kept (external CDNs)
    - Bare storage keys → /media/{key}
    """
    url = (raw or "").strip()
    if not url:
        return ""

    prefix = _media_url_prefix()

    if url.startswith(prefix):
        return url[:500]

    if url.startswith("/media/"):
        return url[:500]

    if url.startswith("media/"):
        return ("/" + url.lstrip("/"))[:500]

    parsed = urlparse(url)
    if parsed.scheme in ("http", "https") and parsed.path:
        path = parsed.path
        if path.startswith(prefix.rstrip("/")) or path.startswith("/media/"):
            if not path.startswith("/"):
                path = "/" + path
            return path[:500]
        return url[:500]

    if not url.startswith("/") and not url.startswith("http"):
        key = url.lstrip("/")
        return f"{prefix}{key}"[:500]

    return url[:500]


def storage_path_to_media_url(saved_path: str) -> str:
    """Turn a default_storage key into a relative /media/... URL for API clients."""
    key = (saved_path or "").strip().lstrip("/")
    if not key:
        return ""
    prefix = _media_url_prefix()
    if key.startswith("media/"):
        return f"/{key}"[:500]
    return f"{prefix}{key}"[:500]
