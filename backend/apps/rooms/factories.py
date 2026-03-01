"""
Factory Boy factories for rooms app.
"""
import factory
from apps.rooms.models import Room, RoomType, Amenity, RoomStatus


class RoomTypeFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = RoomType

    code = factory.Sequence(lambda n: f"type{n}")
    name = factory.LazyAttribute(lambda o: f"Room Type {o.code}")
    description = factory.Faker("paragraph")


class AmenityFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Amenity

    code = factory.Sequence(lambda n: f"amenity{n}")
    name = factory.LazyAttribute(lambda o: f"Amenity {o.code}")
    icon = ""


class RoomFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Room

    room_number = factory.Sequence(lambda n: f"{100 + n}")
    room_type = factory.SubFactory(RoomTypeFactory)
    bed_type = "King"
    room_size_sqft = 350
    price_per_night = factory.Faker("pydecimal", left_digits=3, right_digits=2, positive=True)
    description = factory.Faker("paragraph")
    status = RoomStatus.AVAILABLE
    floor_number = 1
    max_occupancy = 2
    is_available = True
    capacity = 2
    images = []

    @factory.post_generation
    def amenities(self, create, extracted, **kwargs):
        if not create:
            return
        if extracted:
            for amenity in extracted:
                self.amenities.add(amenity)
