# Seed a default RoomType so admin can add rooms without "room type" empty

from django.db import migrations


def create_default_room_type(apps, schema_editor):
    RoomType = apps.get_model("rooms", "RoomType")
    if not RoomType.objects.exists():
        RoomType.objects.create(code="standard", name="Standard", description="Standard room")


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0005_add_room_beds_washrooms"),
    ]

    operations = [
        migrations.RunPython(create_default_room_type, noop),
    ]
