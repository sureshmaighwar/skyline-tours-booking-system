"""
Create or update a demo `room_platforms` row per room so list/detail APIs return amenities + balcony view.

Usage (from backend dir):
  python manage.py seed_room_platform_demo
  python manage.py seed_room_platform_demo --room-id 3

If inserts fail with ``platforms_pkey`` duplicate key, the Postgres sequence for ``platforms.id``
is out of sync (common after restores / manual inserts). This command resyncs it and retries.
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import connection
from django.db.utils import IntegrityError

from apps.bookings.models import Platform, RoomPlatform
from apps.rooms.models import Room


def _resync_platforms_id_sequence_postgres() -> bool:
    if connection.vendor != "postgresql":
        return False
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT setval(
                    pg_get_serial_sequence('platforms', 'id'),
                    (SELECT COALESCE(MAX(id), 1) FROM platforms),
                    true
                );
                """
            )
    except Exception:
        return False
    return True


def _get_or_create_demo_platform(stdout, style) -> Platform:
    existing = Platform.objects.filter(name="Stayline Demo").first()
    if existing:
        return existing

    fields = {
        "name": "Stayline Demo",
        "description": "Synthetic platform for local dev amenities",
        "commission_rate": Decimal("0.1500"),
        "usd_exchange_rate": Decimal("1.0000"),
        "is_active": True,
    }

    for attempt in range(2):
        try:
            return Platform.objects.create(**fields)
        except IntegrityError as exc:
            err = str(exc).lower()
            if "platforms_pkey" not in err and "duplicate key" not in err:
                raise
            if attempt == 0 and _resync_platforms_id_sequence_postgres():
                stdout.write(
                    style.WARNING(
                        "Adjusted platforms.id sequence (was out of sync with MAX(id)); retrying create."
                    )
                )
                continue
            fallback = Platform.objects.order_by("id").first()
            if fallback:
                stdout.write(
                    style.WARNING(
                        f"Could not create 'Stayline Demo' platform ({exc!s}); "
                        f"using existing platform id={fallback.id} ({fallback.name!r})."
                    )
                )
                return fallback
            raise

    raise RuntimeError("unreachable")


class Command(BaseCommand):
    help = "Attach demo RoomPlatform flags (WiFi, TV, balcony, etc.) for testing guest amenities."

    def add_arguments(self, parser):
        parser.add_argument(
            "--room-id",
            type=int,
            default=None,
            help="Only this room id (default: all rooms).",
        )

    def handle(self, *args, **options):
        rid = options.get("room_id")
        qs = Room.objects.all().order_by("id")
        if rid is not None:
            qs = qs.filter(pk=rid)

        platform = _get_or_create_demo_platform(self.stdout, self.style)

        n = 0
        for room in qs:
            price = room.websites_price_per_night or Decimal("99.00")
            _, created = RoomPlatform.objects.update_or_create(
                room=room,
                platform=platform,
                defaults={
                    "platform_price_usd": price,
                    "usd_exchange_rate": Decimal("1.0000"),
                    "description": "Demo listing for development.",
                    "wifi": True,
                    "air_conditioning": True,
                    "heating": True,
                    "parking": True,
                    "tv": True,
                    "mini_bar": True,
                    "safe": True,
                    "balcony": True,
                    "hair_dryer": True,
                    "kitchen": False,
                    "is_active": True,
                },
            )
            n += 1
            self.stdout.write(
                self.style.SUCCESS(
                    f"{'Created' if created else 'Updated'} RoomPlatform for room {room.id} ({room.room_number})"
                )
            )

        if n == 0:
            self.stdout.write(self.style.WARNING("No rooms matched."))
        else:
            self.stdout.write(self.style.SUCCESS(f"Done. {n} room(s) updated."))
