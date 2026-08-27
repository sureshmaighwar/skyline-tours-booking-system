"""
Factory Boy factories for rooms app (FinalDB-aligned).
"""
import factory
from apps.rooms.models import Room, RoomType, Amenity, RoomStatus


class RoomStatusFactory(factory.django.DjangoModelFactory):
    """room_status rows are display strings in DB (e.g. Available, Maintenance)."""

    class Meta:
        model = RoomStatus
        django_get_or_create = ("status",)

    status = "Available"


class RoomTypeFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = RoomType

    type = factory.Sequence(lambda n: f"Suite Type {n}")


class AmenityFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Amenity

    name = factory.Sequence(lambda n: f"Amenity {n}")
    description = factory.Faker("sentence", nb_words=4)


class RoomFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Room

    room_number = factory.Sequence(lambda n: f"{100 + n}")
    room_name = factory.Faker("word")
    room_type = factory.SubFactory(RoomTypeFactory)
    floor_number = 1
    capacity = 2
    max_beds = 2
    area_m2 = factory.Faker("pydecimal", left_digits=2, right_digits=1, positive=True)
    bathrooms = 1
    websites_price_per_night = factory.Faker(
        "pydecimal", left_digits=3, right_digits=2, positive=True
    )
    is_available = True
    room_status = factory.SubFactory(RoomStatusFactory)

    @factory.post_generation
    def amenities(self, create, extracted, **kwargs):
        if not create:
            return
        if extracted:
            for amenity in extracted:
                self.amenities.add(amenity)
