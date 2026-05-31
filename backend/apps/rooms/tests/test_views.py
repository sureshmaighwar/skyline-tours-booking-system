"""API tests for rooms app."""
import pytest
from rest_framework import status

from apps.rooms.factories import RoomFactory, RoomTypeFactory
from apps.rooms.models import Room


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

    def test_public_list_excludes_unavailable(self, api_client):
        listed = RoomFactory(is_available=True)
        RoomFactory(is_available=False)
        resp = api_client.get("/api/rooms/")
        assert resp.status_code == status.HTTP_200_OK
        body = resp.json()
        payload = body.get("data", body)
        results = payload.get("results", payload if isinstance(payload, list) else [])
        ids = {row["id"] for row in results}
        assert listed.id in ids
        assert all(row.get("is_available") is not False for row in results)

    def test_public_list_excludes_missing_room_type(self, api_client):
        listed = RoomFactory(is_available=True)
        Room.objects.filter(pk=listed.pk).update(room_type=None)
        orphan = RoomFactory(is_available=True)
        Room.objects.filter(pk=orphan.pk).update(room_type=None)
        typed = RoomFactory(is_available=True)
        resp = api_client.get("/api/rooms/")
        assert resp.status_code == status.HTTP_200_OK
        body = resp.json()
        payload = body.get("data", body)
        results = payload.get("results", payload if isinstance(payload, list) else [])
        ids = {row["id"] for row in results}
        assert typed.id in ids
        assert listed.id not in ids
        assert orphan.id not in ids

    def test_retrieve_room(self, api_client):
        room = RoomFactory(room_number="201")
        resp = api_client.get(f"/api/rooms/{room.pk}/")
        assert resp.status_code == status.HTTP_200_OK
        r = resp.json()
        if "data" in r:
            r = r["data"]
        assert r.get("room_number") == "201" or "201" in str(r)

    def test_retrieve_unlisted_room_not_found(self, api_client):
        room = RoomFactory(is_available=False)
        resp = api_client.get(f"/api/rooms/{room.pk}/")
        assert resp.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
class TestRoomTypes:
    def test_list_room_types(self, api_client):
        RoomTypeFactory(type="Double")
        resp = api_client.get("/api/rooms/types/")
        assert resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
class TestAmenities:
    def test_list_amenities(self, api_client):
        resp = api_client.get("/api/rooms/amenities/")
        assert resp.status_code == status.HTTP_200_OK
        body = resp.json()
        data = body.get("data", body)
        assert isinstance(data, list)
        assert len(data) >= 10
        assert any(row.get("code") == "wifi" for row in data)
