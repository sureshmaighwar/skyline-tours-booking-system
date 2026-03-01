# Add new Booking fields and alter FKs (SET_NULL user, RESTRICT room)

import uuid
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import django.core.validators


def backfill_booking_dates_and_reference(apps, schema_editor):
    Booking = apps.get_model("bookings", "Booking")
    import random
    import string
    from django.utils import timezone
    for b in Booking.objects.all():
        if getattr(b, "check_in", None):
            b.check_in_date = b.check_in
        else:
            b.check_in_date = b.check_in_date or timezone.now().date()
        if getattr(b, "check_out", None):
            b.check_out_date = b.check_out
        else:
            b.check_out_date = b.check_out_date or timezone.now().date()
        if not b.booking_reference:
            date_part = timezone.now().strftime("%Y%m%d")
            suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
            ref = f"SKY-{date_part}-{suffix}"
            while Booking.objects.filter(booking_reference=ref).exists():
                suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
                ref = f"SKY-{date_part}-{suffix}"
            b.booking_reference = ref
        b.uuid = uuid.uuid4()
        b.save(update_fields=["check_in_date", "check_out_date", "booking_reference", "uuid"])


class Migration(migrations.Migration):

    dependencies = [
        ("bookings", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="booking",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, null=True, unique=True),
        ),
        migrations.AddField(
            model_name="booking",
            name="check_in_date",
            field=models.DateField(null=True),
        ),
        migrations.AddField(
            model_name="booking",
            name="check_out_date",
            field=models.DateField(null=True),
        ),
        migrations.AddField(
            model_name="booking",
            name="total_price",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=12, validators=[django.core.validators.MinValueValidator(0)]),
        ),
        migrations.AddField(
            model_name="booking",
            name="payment_status",
            field=models.CharField(
                choices=[("pending", "Pending"), ("paid", "Paid"), ("refunded", "Refunded")],
                default="pending",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="booking",
            name="booking_status",
            field=models.CharField(
                choices=[("confirmed", "Confirmed"), ("cancelled", "Cancelled"), ("completed", "Completed")],
                default="confirmed",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="booking",
            name="guest_count",
            field=models.PositiveIntegerField(default=1),
        ),
        migrations.AddField(
            model_name="booking",
            name="special_requests",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="booking",
            name="external_gateway_ref",
            field=models.CharField(blank=True, db_index=True, max_length=255),
        ),
        migrations.AddField(
            model_name="booking",
            name="booking_reference",
            field=models.CharField(db_index=True, editable=False, max_length=32, null=True, unique=True),
        ),
        migrations.RunPython(backfill_booking_dates_and_reference, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="booking",
            name="check_in_date",
            field=models.DateField(),
        ),
        migrations.AlterField(
            model_name="booking",
            name="check_out_date",
            field=models.DateField(),
        ),
        migrations.AlterField(
            model_name="booking",
            name="booking_reference",
            field=models.CharField(db_index=True, editable=False, max_length=32, unique=True),
        ),
        migrations.AlterField(
            model_name="booking",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True),
        ),
        migrations.AlterField(
            model_name="booking",
            name="user",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="bookings", to=settings.AUTH_USER_MODEL),
        ),
        migrations.AlterField(
            model_name="booking",
            name="room",
            field=models.ForeignKey(on_delete=django.db.models.deletion.RESTRICT, related_name="bookings", to="rooms.room"),
        ),
    ]
