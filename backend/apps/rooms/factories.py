"""
Factory Boy factories for rooms app (FinalDB-aligned).
"""
import factory
from apps.rooms.models import Room, RoomType, Amenity, RoomStatus


class RoomTypeFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = RoomType

    type = factory.Sequence(lambda n: f"Suite Type {n}")
    description = factory.Faker("sentence", nb_words=6)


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
    area_m2 = None
    bathrooms = 1
    price_per_night = factory.Faker("pydecimal", left_digits=3, right_digits=2, positive=True)
    is_available = True
    status = RoomStatus.AVAILABLE

    @factory.post_generation
    def amenities(self, create, extracted, **kwargs):
        if not create:
            return
        if extracted:
            for amenity in extracted:
                self.amenities.add(amenity)
