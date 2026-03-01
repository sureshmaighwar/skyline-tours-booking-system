"""API tests for rooms app."""
import pytest
from rest_framework import status
from apps.rooms.factories import RoomFactory, RoomTypeFactory, AmenityFactory


@pytest.mark.django_db
class TestRoomList:
    def test_list_rooms_allow_anon(self, api_client):
        RoomFactory.create_batch(2)
        resp = api_client.get("/api/rooms/")
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json()
        assert "results" in data or "data" in data or isinstance(data, list)
        if "results" in data:
            assert len(data["results"]) >= 2
        elif "data" in data and "results" in data.get("data", {}):
            assert len(data["data"]["results"]) >= 2

    def test_retrieve_room(self, api_client):
        room = RoomFactory(room_number="201")
        resp = api_client.get(f"/api/rooms/{room.uuid}/")
        assert resp.status_code == status.HTTP_200_OK
        r = resp.json()
        if "data" in r:
            r = r["data"]
        assert r.get("room_number") == "201" or room.room_number in str(r)


@pytest.mark.django_db
class TestRoomTypes:
    def test_list_room_types(self, api_client):
        RoomTypeFactory(code="double", name="Double")
        resp = api_client.get("/api/rooms/types/")
        assert resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
class TestAmenities:
    def test_list_amenities(self, api_client):
        AmenityFactory(code="wifi", name="WiFi")
        resp = api_client.get("/api/rooms/amenities/")
        assert resp.status_code == status.HTTP_200_OK
