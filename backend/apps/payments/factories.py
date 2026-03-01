"""
Factory Boy factories for payments app.
"""
import factory
from apps.payments.models import Payment, PaymentMethod, PaymentStatus
from apps.bookings.factories import BookingFactory


class PaymentFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Payment

    booking = factory.SubFactory(BookingFactory)
    amount = factory.Faker("pydecimal", left_digits=3, right_digits=2, positive=True)
    payment_method = PaymentMethod.CREDIT_CARD
    transaction_id = factory.Sequence(lambda n: f"TXN-TEST-{n:06d}")
    status = PaymentStatus.PENDING
    gateway_response = {}
