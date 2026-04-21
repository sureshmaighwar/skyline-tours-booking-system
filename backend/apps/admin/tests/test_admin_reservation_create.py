"""POST /api/admin/reservations/ — staff manual reservation create."""
import pytest
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework import status

from apps.bookings.models import Platform


@pytest.mark.django_db
def test_admin_create_reservation(receptionist_client):
    from apps.rooms.factories import RoomFactory

    room = RoomFactory()
    platform = Platform.objects.create(name="Direct-Test-Admin-Create")

    today = timezone.now().date()
    check_out = today + timedelta(days=2)

    body = {
        "room_id": room.pk,
        "check_in": today.isoformat(),
        "check_out": check_out.isoformat(),
        "platform_id": platform.pk,
        "guest_first_name": "Walk",
        "guest_last_name": "In",
        "guest_email": "walkin_test@example.com",
        "guest_phone": "+20101234567890",
        "guest_id_number": "AB1234567",
        "payment_method": "Cash",
        "mark_fully_paid": True,
        "confirmed": True,
    }

    resp = receptionist_client.post("/api/admin/reservations/", body, format="json")
    assert resp.status_code == status.HTTP_201_CREATED, resp.content
    payload = resp.json()
    assert payload.get("success") is True
    data = payload.get("data") or {}
    assert data.get("room_id") == room.pk
    assert data.get("platform_id") == platform.pk
    assert Decimal(str(data.get("actually_paid"))) == Decimal(str(data.get("total_payment")))


@pytest.mark.django_db
def test_admin_create_reservation_requires_auth(api_client):
    resp = api_client.post("/api/admin/reservations/", {}, format="json")
    assert resp.status_code == status.HTTP_401_UNAUTHORIZED
