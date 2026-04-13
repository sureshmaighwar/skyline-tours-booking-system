"""
Factory Boy factories for bookings app (Reservation = Booking alias).
"""
from datetime import timedelta
from decimal import Decimal

import factory
from django.utils import timezone

from apps.bookings.models import Reservation, BookingHold, Review
from apps.accounts.factories import UserFactory
from apps.rooms.factories import RoomFactory


class ReservationFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Reservation

    user = factory.SubFactory(UserFactory)
    room = factory.SubFactory(RoomFactory)
    platform = None
    check_in = factory.LazyFunction(lambda: timezone.now().date() + timedelta(days=7))
    check_out = factory.LazyFunction(lambda: timezone.now().date() + timedelta(days=9))
    total_payment = factory.Faker("pydecimal", left_digits=4, right_digits=2, positive=True)
    actually_paid = Decimal("0")
    confirmed = True
    canceled = False
    hold = False


# Backward compatibility for tests and payments
BookingFactory = ReservationFactory


class BookingHoldFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = BookingHold

    room = factory.SubFactory(RoomFactory)
    user = factory.SubFactory(UserFactory)
    expires_at = factory.LazyFunction(lambda: timezone.now() + timedelta(minutes=10))
    is_active = True


class ReviewFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Review

    booking = factory.SubFactory(ReservationFactory)
    rating = 5
    comment = factory.Faker("paragraph")
    verified = True
