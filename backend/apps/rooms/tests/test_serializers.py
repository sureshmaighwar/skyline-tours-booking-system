"""Serializer tests for rooms app."""
import pytest

from apps.rooms.serializers import RoomTypeSerializer, AmenitySerializer, RoomListSerializer
from apps.rooms.factories import RoomFactory, RoomTypeFactory, AmenityFactory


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
