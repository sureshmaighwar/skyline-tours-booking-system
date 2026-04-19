"""
WebSocket tests: connection, auth, event emission, channel groups.
Run with: pytest tests/test_websocket.py -v
Requires: pytest, pytest-asyncio, pytest-django, channels (Communicator).
"""
import pytest
from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken

from config.asgi import application
from apps.rooms.factories import RoomFactory

User = get_user_model()


def _ws_headers():
    """
    AllowedHostsOriginValidator matches Origin host to ALLOWED_HOSTS.
    CI sets ALLOWED_HOSTS=localhost,testserver (no 127.0.0.1); a fixed Origin of
    http://127.0.0.1 was rejected there → WebsocketDenier closes with 1000, not 4401.
    """
    for raw in settings.ALLOWED_HOSTS:
        h = raw.strip()
        if not h or h == "*":
            continue
        hostname = h.lstrip(".")
        return [(b"origin", f"http://{hostname}".encode("ascii"))]
    return [(b"origin", b"http://localhost")]


_WS_HEADERS = _ws_headers()


@database_sync_to_async
def _create_user(**kwargs):
    return User.objects.create_user(**kwargs)


@database_sync_to_async
def _create_room(**kwargs):
    return RoomFactory(**kwargs)


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_websocket_connection_rejected_without_token():
    """Unauthenticated connection should be closed with 4401."""
    communicator = WebsocketCommunicator(
        application,
        "/ws/bookings/",
        headers=_WS_HEADERS,
    )
    connected, close_code = await communicator.connect()
    # Consumer closes before accept(); Channels reports that as connected=False + code.
    assert connected is False
    assert close_code == 4401


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_websocket_connection_accepted_with_jwt():
    """Authenticated connection with valid JWT should be accepted."""
    user = await _create_user(
        username="wsuser",
        email="ws@test.com",
        password="testpass123!",
    )
    token = str(AccessToken.for_user(user))
    communicator = WebsocketCommunicator(
        application,
        f"/ws/bookings/?token={token}",
        headers=_WS_HEADERS,
    )
    connected, _ = await communicator.connect()
    assert connected
    await communicator.disconnect()


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_booking_status_update_event():
    """Sending to user channel should deliver booking_status_update to that user's connection."""
    user = await _create_user(
        username="wsuser2",
        email="ws2@test.com",
        password="testpass123!",
    )
    token = str(AccessToken.for_user(user))
    communicator = WebsocketCommunicator(
        application,
        f"/ws/bookings/?token={token}",
        headers=_WS_HEADERS,
    )
    connected, _ = await communicator.connect()
    assert connected

    layer = get_channel_layer()
    await layer.group_send(
        f"user_{user.pk}",
        {
            "type": "booking_status_update",
            "booking_id": "00000000-0000-0000-0000-000000000001",
            "booking_reference": "SKY-TEST-001",
            "booking_status": "confirmed",
            "payment_status": "paid",
        },
    )

    response = await communicator.receive_json_from()
    assert response["type"] == "booking_status_update"
    assert response["booking_reference"] == "SKY-TEST-001"
    assert response["booking_status"] == "confirmed"

    await communicator.disconnect()


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_channel_group_rooms():
    """Room consumer joins rooms_{room_id} and receives room_availability_changed."""
    user = await _create_user(
        username="roomuser",
        email="room@test.com",
        password="testpass123!",
    )
    room = await _create_room(room_number="101")
    token = str(AccessToken.for_user(user))
    rid = str(room.pk)
    communicator = WebsocketCommunicator(
        application,
        f"/ws/rooms/{rid}/?token={token}",
        headers=_WS_HEADERS,
    )
    connected, _ = await communicator.connect()
    assert connected

    layer = get_channel_layer()
    await layer.group_send(
        f"rooms_{rid}",
        {
            "type": "room_availability_changed",
            "room_id": rid,
            "available": False,
            "reason": "booking_confirmed",
        },
    )

    response = await communicator.receive_json_from()
    assert response["type"] == "room_availability_changed"
    assert response["room_id"] == rid
    assert response["available"] is False

    await communicator.disconnect()
