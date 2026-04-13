from django.db import migrations


class Migration(migrations.Migration):
    """Align ORM field name with schema FK; column stays cancelation_reason_id."""

    dependencies = [
        ("bookings", "0002_alter_bookinghold_table"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.RenameField(
                    model_name="reservation",
                    old_name="cancelation_reason_ref",
                    new_name="cancelation_reason",
                ),
            ],
            database_operations=[],
        ),
    ]
