"""
Trigger Booking.com ingest from ``bookings_state.json`` (same logic as Celery beat task).

Uses ``BOOKING_COM_STATE_JSON_PATH`` when ``--path`` is omitted.

  python manage.py sync_booking_com
  python manage.py sync_booking_com --path "E:/path/to/bookings_state.json"
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.bookings.ota_booking_com import ingest_bookings_state_file


class Command(BaseCommand):
    help = "Ingest Booking.com scraper JSON into reservations (manual / CI)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--path",
            type=str,
            default="",
            help="Path to bookings_state.json (defaults to BOOKING_COM_STATE_JSON_PATH)",
        )
        parser.add_argument(
            "--no-reconcile",
            action="store_true",
            help="Do not mark OTA rows missing from this snapshot as canceled",
        )

    def handle(self, *args, **options):
        path = (options["path"] or "").strip() or (getattr(settings, "BOOKING_COM_STATE_JSON_PATH", "") or "").strip()
        if not path:
            raise CommandError(
                "No JSON path: set BOOKING_COM_STATE_JSON_PATH in .env or pass --path"
            )

        result = ingest_bookings_state_file(path, reconcile=not options["no_reconcile"])
        self.stdout.write(self.style.SUCCESS(str(result)))
