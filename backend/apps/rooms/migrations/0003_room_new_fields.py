# Add new Room fields and M2M amenities

import uuid
from django.db import migrations, models
import django.db.models.deletion


def set_room_number_and_uuid(apps, schema_editor):
    Room = apps.get_model("rooms", "Room")
    for room in Room.objects.all():
        room.room_number = f"R{room.id}"
        room.uuid = uuid.uuid4()
        room.save(update_fields=["room_number", "uuid"])


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0002_roomtype_amenity"),
    ]

    operations = [
        migrations.AddField(
            model_name="room",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, null=True, unique=True),
        ),
        migrations.AddField(
            model_name="room",
            name="room_number",
            field=models.CharField(max_length=10, null=True, unique=True),
        ),
        migrations.AddField(
            model_name="room",
            name="room_type",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="rooms", to="rooms.roomtype"),
        ),
        migrations.AddField(
            model_name="room",
            name="bed_type",
            field=models.CharField(blank=True, max_length=100),
        ),
        migrations.AddField(
            model_name="room",
            name="room_size_sqft",
            field=models.IntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="room",
            name="bed_size",
            field=models.CharField(blank=True, max_length=50),
        ),
        migrations.AddField(
            model_name="room",
            name="images",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="room",
            name="status",
            field=models.CharField(
                choices=[("available", "Available"), ("booked", "Booked"), ("maintenance", "Maintenance")],
                default="available",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="room",
            name="floor_number",
            field=models.IntegerField(default=1),
        ),
        migrations.AddField(
            model_name="room",
            name="max_occupancy",
            field=models.PositiveIntegerField(default=1),
        ),
        migrations.RunPython(set_room_number_and_uuid, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="room",
            name="room_number",
            field=models.CharField(max_length=10, unique=True),
        ),
        migrations.AlterField(
            model_name="room",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True),
        ),
        migrations.AddField(
            model_name="room",
            name="amenities",
            field=models.ManyToManyField(blank=True, related_name="rooms", to="rooms.amenity"),
        ),
    ]
