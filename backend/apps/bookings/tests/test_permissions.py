"""Permission classes for reservations."""
import pytest
from unittest.mock import MagicMock

from apps.accounts.models import UserRole
from apps.accounts.factories import UserFactory
from apps.bookings.factories import BookingFactory
from apps.bookings.permissions import IsReservationOwner, IsAdminOrManager


@pytest.mark.django_db
class TestIsReservationOwner:
    def test_owner_allowed(self):
        user = UserFactory()
        res = BookingFactory(user=user)
        perm = IsReservationOwner()
        request = MagicMock()
        request.user = user
        assert perm.has_object_permission(request, None, res) is True

    def test_other_user_denied(self):
        owner = UserFactory()
        other = UserFactory()
        res = BookingFactory(user=owner)
        perm = IsReservationOwner()
        request = MagicMock()
        request.user = other
        assert perm.has_object_permission(request, None, res) is False


@pytest.mark.django_db
class TestIsAdminOrManager:
    def test_super_admin(self):
        u = UserFactory(role=UserRole.SUPER_ADMIN)
        perm = IsAdminOrManager()
        request = MagicMock()
        request.user = u
        assert perm.has_permission(request, None) is True

    def test_manager(self):
        u = UserFactory(role=UserRole.MANAGER)
        perm = IsAdminOrManager()
        request = MagicMock()
        request.user = u
        assert perm.has_permission(request, None) is True

    def test_customer_denied(self):
        u = UserFactory(role=UserRole.CUSTOMER)
        perm = IsAdminOrManager()
        request = MagicMock()
        request.user = u
        assert perm.has_permission(request, None) is False

    def test_receptionist_denied(self):
        u = UserFactory(role=UserRole.RECEPTIONIST)
        perm = IsAdminOrManager()
        request = MagicMock()
        request.user = u
        assert perm.has_permission(request, None) is False
