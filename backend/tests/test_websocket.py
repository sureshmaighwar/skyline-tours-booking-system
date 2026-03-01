"""
WebSocket tests: connection, auth, event emission, channel groups.
Run with: pytest tests/test_websocket.py -v
Requires: pytest, pytest-asyncio, pytest-django, channels (Communicator).
"""
import pytest
from channels.testing import WebsocketCommunicator
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken

from config.asgi import application
from apps.rooms.models import Room

User = get_user_model()


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_websocket_connection_rejected_without_token():
    """Unauthenticated connection should be closed with 4401."""
    communicator = WebsocketCommunicator(
        application,
        "/ws/bookings/",
    )
    connected, _ = await communicator.connect()
    assert connected
    # Server should close with code 4401 (unauthorized)
    await communicator.wait_for_close()
    assert communicator.close_code == 4401


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_websocket_connection_accepted_with_jwt():
    """Authenticated connection with valid JWT should be accepted."""
    user = User.objects.create_user(
        username="wsuser",
        email="ws@test.com",
        password="testpass123!",
    )
    token = str(AccessToken.for_user(user))
    communicator = WebsocketCommunicator(
        application,
        f"/ws/bookings/?token={token}",
    )
    connected, _ = await communicator.connect()
    assert connected
    await communicator.disconnect()


@pytest.mark.django_db
@pytest.mark.asyncio
async def test_booking_status_update_event():
    """Sending to user channel should deliver booking_status_update to that user's connection."""
    user = User.objects.create_user(
        username="wsuser2",
        email="ws2@test.com",
        password="testpass123!",
    )
    token = str(AccessToken.for_user(user))
    communicator = WebsocketCommunicator(
        application,
        f"/ws/bookings/?token={token}",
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
    user = User.objects.create_user(
        username="roomuser",
        email="room@test.com",
        password="testpass123!",
    )
    room = Room.objects.create(
        room_number="101",
        price_per_night=100,
        status="available",
    )
    token = str(AccessToken.for_user(user))
    communicator = WebsocketCommunicator(
        application,
        f"/ws/rooms/{room.uuid}/?token={token}",
    )
    connected, _ = await communicator.connect()
    assert connected

    layer = get_channel_layer()
    await layer.group_send(
        f"rooms_{room.uuid}",
        {
            "type": "room_availability_changed",
            "room_id": str(room.uuid),
            "available": False,
            "reason": "booking_confirmed",
        },
    )

    response = await communicator.receive_json_from()
    assert response["type"] == "room_availability_changed"
    assert response["room_id"] == str(room.uuid)
    assert response["available"] is False

    await communicator.disconnect()
