"""API tests: /api/rooms/."""
import pytest
from rest_framework import status

from apps.rooms.factories import RoomFactory


@pytest.mark.django_db
@pytest.mark.api
class TestRoomAPI:
    def test_list_public(self, api_client):
        RoomFactory.create_batch(2)
        r = api_client.get("/api/rooms/")
        assert r.status_code == status.HTTP_200_OK

    def test_detail(self, api_client):
        room = RoomFactory(room_number="303")
        r = api_client.get(f"/api/rooms/{room.pk}/")
        assert r.status_code == status.HTTP_200_OK

    def test_types(self, api_client):
        r = api_client.get("/api/rooms/types/")
        assert r.status_code == status.HTTP_200_OK
