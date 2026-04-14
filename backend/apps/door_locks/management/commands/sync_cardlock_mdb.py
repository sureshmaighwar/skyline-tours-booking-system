"""Run one CardLock MDB RoomInfo poll + ingest heartbeat (same as Celery ``sync_door_lock_data``)."""
from django.core.management.base import BaseCommand

from apps.door_locks.tasks import run_door_lock_sync_cycle


class Command(BaseCommand):
    help = "Poll CardLock RoomInfo from CARDLOCK_DATABASE_PATH and print sync summary."

    def handle(self, *args, **options):
        result = run_door_lock_sync_cycle()
        self.stdout.write(self.style.SUCCESS(str(result)))
