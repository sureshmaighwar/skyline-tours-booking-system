from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("bookings", "0001_initial"),
    ]

    operations = [
        migrations.AlterModelTable(
            name="BookingHold",
            table="booking_holds",
        ),
    ]
