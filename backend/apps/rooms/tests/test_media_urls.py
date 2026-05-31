"""Tests for room image URL normalization."""
import pytest

from apps.rooms.media_urls import normalize_room_image_url, storage_path_to_media_url


class TestNormalizeRoomImageUrl:
    def test_strips_localhost_absolute_to_media_path(self):
        raw = "http://127.0.0.1:8000/media/rooms/2026/05/abc.jpg"
        assert normalize_room_image_url(raw) == "/media/rooms/2026/05/abc.jpg"

    def test_keeps_relative_media_path(self):
        assert normalize_room_image_url("/media/rooms/x.jpg") == "/media/rooms/x.jpg"

    def test_keeps_external_https(self):
        url = "https://images.unsplash.com/photo-123.jpg"
        assert normalize_room_image_url(url) == url

    def test_storage_key_to_media_url(self):
        assert storage_path_to_media_url("rooms/2026/05/uuid.jpg") == "/media/rooms/2026/05/uuid.jpg"
