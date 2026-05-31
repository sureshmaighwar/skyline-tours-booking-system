"""Serializer tests for rooms app."""
import pytest

from apps.rooms.serializers import (
    RoomTypeSerializer,
    AmenitySerializer,
    RoomListSerializer,
    RoomImageSerializer,
    RoomCreateUpdateSerializer,
)
from apps.rooms.factories import RoomFactory, RoomTypeFactory, AmenityFactory
from apps.rooms.models import RoomImage


@pytest.mark.django_db
class TestRoomTypeSerializer:
    def test_fields(self):
        rt = RoomTypeFactory(type="Standard")
        ser = RoomTypeSerializer(rt)
        assert ser.data["type"] == "Standard"


@pytest.mark.django_db
class TestAmenitySerializer:
    def test_fields(self):
        a = AmenityFactory(name="Pool")
        ser = AmenitySerializer(a)
        assert ser.data["name"] == "Pool"


@pytest.mark.django_db
class TestRoomListSerializer:
    def test_nested_room_type(self):
        room = RoomFactory()
        ser = RoomListSerializer(room)
        assert ser.data["room_number"] == room.room_number
        assert "room_type" in ser.data

    def test_display_name_uses_room_name(self):
        room = RoomFactory(room_name="Single room with private bathroom")
        ser = RoomListSerializer(room)
        assert ser.data["display_name"] == "Single room with private bathroom"

    def test_display_name_falls_back_to_type_room(self):
        rt = RoomTypeFactory(type="Twin")
        room = RoomFactory(room_name="", room_type=rt)
        ser = RoomListSerializer(room)
        assert ser.data["display_name"] == "Twin room"


@pytest.mark.django_db
class TestRoomImageSerializer:
    def test_read_normalizes_absolute_localhost(self):
        room = RoomFactory()
        RoomImage.objects.create(
            room=room,
            image_url="http://127.0.0.1:8000/media/rooms/2026/05/x.jpg",
            image_order=0,
        )
        img = room.images.first()
        ser = RoomImageSerializer(img)
        assert ser.data["image_url"] == "/media/rooms/2026/05/x.jpg"


@pytest.mark.django_db
class TestRoomCreateUpdateImages:
    def test_replace_images_stores_relative_path(self):
        room = RoomFactory()
        ser = RoomCreateUpdateSerializer(
            room,
            data={"images": ["http://localhost:8000/media/rooms/test.png"]},
            partial=True,
        )
        assert ser.is_valid(), ser.errors
        ser.save()
        assert room.images.count() == 1
        assert room.images.first().image_url == "/media/rooms/test.png"
