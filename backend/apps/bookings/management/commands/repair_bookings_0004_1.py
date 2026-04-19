"""
Fix InconsistentMigrationHistory when 0005_ota_booking_com was applied before 0004_1 existed.

Run once after pulling the migration graph change:

  python manage.py repair_bookings_0004_1
  python manage.py migrate

Safe to run multiple times (no-op if already recorded).
"""

from django.core.management.base import BaseCommand
from django.db import connection
from django.db.migrations.recorder import MigrationRecorder


MIGRATION_NAME = "0004_1_create_booking_core_tables_if_missing"


class Command(BaseCommand):
    help = (
        "Record bookings.%s in django_migrations when your DB already had 0005 applied "
        "without this bridge migration (fixes inconsistent history)." % MIGRATION_NAME
    )

    def handle(self, *args, **options):
        recorder = MigrationRecorder(connection)
        recorder.ensure_schema()
        applied = recorder.applied_migrations()

        if ("bookings", MIGRATION_NAME) in applied:
            self.stdout.write(self.style.SUCCESS("bookings.%s is already recorded." % MIGRATION_NAME))
            return

        if ("bookings", "0005_ota_booking_com") not in applied:
            self.stdout.write(
                self.style.WARNING(
                    "bookings.0005_ota_booking_com is not applied yet. "
                    "Run: python manage.py migrate"
                )
            )
            return

        recorder.record_applied("bookings", MIGRATION_NAME)
        self.stdout.write(
            self.style.SUCCESS(
                "Recorded bookings.%s. Next: python manage.py migrate" % MIGRATION_NAME
            )
        )
