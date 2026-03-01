"""
Factory Boy factories for bookings app.
"""
from datetime import timedelta
import factory
from django.utils import timezone
from apps.bookings.models import Booking, BookingHold, Review
from apps.bookings.models import PaymentStatus as BookingPaymentStatus
from apps.bookings.models import BookingStatus
from apps.accounts.factories import UserFactory
from apps.rooms.factories import RoomFactory


class BookingFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Booking

    user = factory.SubFactory(UserFactory)
    room = factory.SubFactory(RoomFactory)
    check_in_date = factory.LazyFunction(lambda: timezone.now().date() + timedelta(days=7))
    check_out_date = factory.LazyFunction(lambda: timezone.now().date() + timedelta(days=9))
    total_price = factory.Faker("pydecimal", left_digits=3, right_digits=2, positive=True)
    payment_status = BookingPaymentStatus.PENDING
    booking_status = BookingStatus.CONFIRMED
    guest_count = 2
    special_requests = ""
    booking_reference = factory.Sequence(lambda n: f"SKY-TEST-{n:04d}")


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

    booking = factory.SubFactory(BookingFactory)
    rating = 5
    comment = factory.Faker("paragraph")
    verified = True
