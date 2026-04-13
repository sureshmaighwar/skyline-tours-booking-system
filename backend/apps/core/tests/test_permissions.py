"""
RBAC integration tests — RoleBasedPermission + matrix (UserRole slugs).
"""
from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import UserRole
from apps.accounts.factories import UserFactory
from apps.bookings.factories import ReservationFactory
from apps.bookings.models import Reservation
from apps.core.permissions import role_has
from apps.rooms.factories import RoomFactory


def _auth(client: APIClient, user):
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.mark.django_db
class TestRoleMatrix:
    def test_super_admin_has_delete_reservations(self):
        assert role_has(UserRole.SUPER_ADMIN.value, "reservations", "delete")

    def test_manager_no_delete_reservations(self):
        assert not role_has(UserRole.MANAGER.value, "reservations", "delete")

    def test_receptionist_can_cancel_not_delete(self):
        assert role_has(UserRole.RECEPTIONIST.value, "reservations", "cancel")
        assert not role_has(UserRole.RECEPTIONIST.value, "reservations", "delete")


@pytest.mark.django_db
class TestReservationRBAC:
    def test_guest_create_without_login(self):
        room = RoomFactory()
        client = APIClient()
        url = reverse("reservation-list")
        check_in = (timezone.now().date() + timedelta(days=10)).isoformat()
        check_out = (timezone.now().date() + timedelta(days=12)).isoformat()
        payload = {
            "room": room.pk,
            "check_in": check_in,
            "check_out": check_out,
            "guest_email": "walkin_guest@example.com",
            "guest_phone": "+971501234567",
            "guest_name": "Walk In Guest",
            "guest_id_number": "AB1234567",
            "agree_to_terms": True,
        }
        response = client.post(url, payload, format="json")
        assert response.status_code == status.HTTP_201_CREATED

    def test_guest_create_fails_without_id(self):
        room = RoomFactory()
        client = APIClient()
        url = reverse("reservation-list")
        check_in = (timezone.now().date() + timedelta(days=10)).isoformat()
        check_out = (timezone.now().date() + timedelta(days=12)).isoformat()
        payload = {
            "room": room.pk,
            "check_in": check_in,
            "check_out": check_out,
            "guest_email": "walkin2@example.com",
            "guest_phone": "+971501234567",
            "guest_name": "Walk In Two",
            "agree_to_terms": True,
        }
        response = client.post(url, payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "guest_id_number" in str(response.data).lower() or "guest_id" in str(response.data).lower()

    def test_customer_cannot_retrieve_other_reservation(self):
        owner = UserFactory(role=UserRole.CUSTOMER)
        other = UserFactory(role=UserRole.CUSTOMER)
        res = ReservationFactory(user=owner)
        client = _auth(APIClient(), other)
        url = reverse("reservation-detail", kwargs={"pk": res.pk})
        response = client.get(url)
        assert response.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

    def test_manager_cannot_destroy_reservation(self):
        staff = UserFactory(role=UserRole.MANAGER)
        res = ReservationFactory()
        client = _auth(APIClient(), staff)
        url = reverse("reservation-detail", kwargs={"pk": res.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_super_admin_can_destroy_reservation(self):
        admin = UserFactory(role=UserRole.SUPER_ADMIN)
        res = ReservationFactory()
        client = _auth(APIClient(), admin)
        url = reverse("reservation-detail", kwargs={"pk": res.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_200_OK
        assert not Reservation.objects.filter(pk=res.pk).exists()


@pytest.mark.django_db
class TestRoomsRBAC:
    def test_housekeeping_cannot_delete_room(self):
        hk = UserFactory(role=UserRole.HOUSEKEEPING)
        room = RoomFactory()
        client = _auth(APIClient(), hk)
        url = reverse("room-detail", kwargs={"pk": room.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_maintenance_cannot_delete_room(self):
        maint = UserFactory(role=UserRole.MAINTENANCE)
        room = RoomFactory()
        client = _auth(APIClient(), maint)
        url = reverse("room-detail", kwargs={"pk": room.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestAdminDestructiveRBAC:
    """Managers/receptionists use the admin API but cannot hard-delete users or rooms."""

    def test_manager_cannot_delete_customer_via_admin(self):
        mgr = UserFactory(role=UserRole.MANAGER)
        cust = UserFactory(role=UserRole.CUSTOMER)
        client = _auth(APIClient(), mgr)
        url = reverse("admin-customers-detail", kwargs={"id": cust.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_super_admin_can_delete_customer_via_admin(self):
        admin = UserFactory(role=UserRole.SUPER_ADMIN)
        cust = UserFactory(role=UserRole.CUSTOMER)
        client = _auth(APIClient(), admin)
        url = reverse("admin-customers-detail", kwargs={"id": cust.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_200_OK

    def test_manager_cannot_delete_employee_via_admin(self):
        mgr = UserFactory(role=UserRole.MANAGER)
        emp = UserFactory(role=UserRole.RECEPTIONIST)
        client = _auth(APIClient(), mgr)
        url = reverse("admin-employees-detail", kwargs={"id": emp.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_manager_cannot_delete_room_via_admin(self):
        mgr = UserFactory(role=UserRole.MANAGER)
        room = RoomFactory()
        client = _auth(APIClient(), mgr)
        url = reverse("admin-rooms-detail", kwargs={"id": room.pk})
        response = client.delete(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN
