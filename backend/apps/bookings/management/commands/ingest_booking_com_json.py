"""
Load ``bookings_state.json`` from the Booking.com scraper and upsert reservations.

Usage::

  python manage.py ingest_booking_com_json --path "E:/path/to/booking.com_scraping/output/bookings_state.json"
"""
from django.core.management.base import BaseCommand

from apps.bookings.ota_booking_com import ingest_bookings_state_file


class Command(BaseCommand):
    help = "Ingest Booking.com scraper bookings_state.json into reservations."

    def add_arguments(self, parser):
        parser.add_argument(
            "--path",
            type=str,
            required=True,
            help="Absolute path to bookings_state.json",
        )
        parser.add_argument(
            "--no-reconcile",
            action="store_true",
            help="Do not mark missing OTA rows as canceled",
        )

    def handle(self, *args, **options):
        path = options["path"]
        result = ingest_bookings_state_file(path, reconcile=not options["no_reconcile"])

        self.stdout.write(self.style.SUCCESS(str(result)))
