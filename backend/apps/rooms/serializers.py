"""
DRF serializers for rooms app - list, detail, create/update, types, amenities, availability query.
"""
from rest_framework import serializers
from .models import RoomType, Amenity, Room, RoomStatus


class RoomTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoomType
        fields = ["id", "code", "name", "description", "created_at"]
        read_only_fields = ["id", "created_at"]


class AmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = ["id", "code", "name", "icon", "created_at"]
        read_only_fields = ["id", "created_at"]


class RoomListSerializer(serializers.ModelSerializer):
    """List view: minimal fields, nested room_type and amenities."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    room_type = RoomTypeSerializer(read_only=True)
    amenities = AmenitySerializer(many=True, read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Room
        fields = [
            "id",
            "room_number",
            "room_type",
            "bed_type",
            "room_size_sqft",
            "bed_size",
            "price_per_night",
            "description",
            "images",
            "amenities",
            "status",
            "status_display",
            "floor_number",
            "max_occupancy",
            "number_of_beds",
            "number_of_washrooms",
            "created_at",
            "updated_at",
        ]


class RoomDetailSerializer(serializers.ModelSerializer):
    """Detail view: all fields with full nested room_type and amenities."""
    id = serializers.UUIDField(source="uuid", read_only=True)
    room_type = RoomTypeSerializer(read_only=True)
    amenities = AmenitySerializer(many=True, read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Room
        fields = [
            "id",
            "room_number",
            "room_type",
            "bed_type",
            "room_size_sqft",
            "bed_size",
            "price_per_night",
            "description",
            "images",
            "amenities",
            "status",
            "status_display",
            "floor_number",
            "max_occupancy",
            "number_of_beds",
            "number_of_washrooms",
            "name",
            "capacity",
            "is_available",
            "created_at",
            "updated_at",
        ]


class RoomCreateUpdateSerializer(serializers.ModelSerializer):
    """Create/update: room_type (id), amenities (list of ids), all writable fields."""
    room_type = serializers.PrimaryKeyRelatedField(
        queryset=RoomType.objects.all(),
        required=False,
        allow_null=True,
    )
    amenities = serializers.PrimaryKeyRelatedField(
        queryset=Amenity.objects.all(),
        many=True,
        required=False,
        allow_empty=True,
    )

    class Meta:
        model = Room
        fields = [
            "room_number",
            "room_type",
            "bed_type",
            "room_size_sqft",
            "bed_size",
            "price_per_night",
            "description",
            "images",
            "amenities",
            "status",
            "floor_number",
            "max_occupancy",
            "number_of_beds",
            "number_of_washrooms",
            "name",
            "capacity",
            "is_available",
        ]

    def validate_room_number(self, value):
        instance = getattr(self, "instance", None)
        qs = Room.objects.filter(room_number__iexact=value)
        if instance:
            qs = qs.exclude(pk=instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A room with this room number already exists.")
        return value

    def validate_price_per_night(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Price cannot be negative.")
        return value


class RoomAvailabilityQuerySerializer(serializers.Serializer):
    """Query params for availability: availability_date or check_in + check_out."""
    availability_date = serializers.DateField(required=False)
    check_in = serializers.DateField(required=False)
    check_out = serializers.DateField(required=False)

    def validate(self, attrs):
        if attrs.get("availability_date"):
            return attrs
        check_in = attrs.get("check_in")
        check_out = attrs.get("check_out")
        if not check_in or not check_out:
            raise serializers.ValidationError(
                "Provide availability_date or both check_in and check_out."
            )
        if check_out <= check_in:
            raise serializers.ValidationError("check_out must be after check_in.")
        return attrs


class RoomAvailabilityUpdateSerializer(serializers.Serializer):
    """POST body for admin to update room availability (status / is_available)."""
    status = serializers.ChoiceField(choices=RoomStatus.choices, required=False)
    is_available = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Provide status and/or is_available.")
        return attrs
