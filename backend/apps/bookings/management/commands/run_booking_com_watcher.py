"""
Continuously ingest Booking.com scraper state JSON when the file changes.

Use this when Celery Beat is not running and you still want near-real-time OTA sync.
"""
from __future__ import annotations

import os
import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.bookings.ota_booking_com import ingest_bookings_state_file


class Command(BaseCommand):
    help = "Watch bookings_state.json and ingest on change."

    def add_arguments(self, parser):
        parser.add_argument(
            "--path",
            type=str,
            default="",
            help="Absolute path to bookings_state.json (defaults to BOOKING_COM_STATE_JSON_PATH).",
        )
        parser.add_argument(
            "--interval-seconds",
            type=int,
            default=20,
            help="Polling interval in seconds.",
        )
        parser.add_argument(
            "--no-reconcile",
            action="store_true",
            help="Do not mark missing OTA rows as canceled.",
        )

    def handle(self, *args, **options):
        path = (options["path"] or getattr(settings, "BOOKING_COM_STATE_JSON_PATH", "")).strip()
        if not path:
            raise CommandError("Set --path or BOOKING_COM_STATE_JSON_PATH in .env.")
        if not os.path.isfile(path):
            raise CommandError(f"File not found: {path}")

        interval = max(5, int(options["interval_seconds"]))
        reconcile = not bool(options["no_reconcile"])
        self.stdout.write(self.style.SUCCESS(f"Watching: {path} (every {interval}s)"))

        last_mtime = None
        while True:
            try:
                current_mtime = os.path.getmtime(path)
                if last_mtime is None or current_mtime > last_mtime:
                    result = ingest_bookings_state_file(path, reconcile=reconcile)
                    last_mtime = current_mtime
                    self.stdout.write(self.style.SUCCESS(f"Ingested: {result}"))
            except KeyboardInterrupt:
                self.stdout.write(self.style.WARNING("Stopped watcher."))
                break
            except Exception as exc:
                self.stdout.write(self.style.ERROR(f"Ingest failed: {exc}"))
            time.sleep(interval)
