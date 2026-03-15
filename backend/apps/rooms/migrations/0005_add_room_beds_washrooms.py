# Add number_of_beds and number_of_washrooms to Room

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0004_alter_room_options_alter_room_id_alter_room_name"),
    ]

    operations = [
        migrations.AddField(
            model_name="room",
            name="number_of_beds",
            field=models.PositiveIntegerField(default=1),
        ),
        migrations.AddField(
            model_name="room",
            name="number_of_washrooms",
            field=models.PositiveIntegerField(default=1),
        ),
    ]
