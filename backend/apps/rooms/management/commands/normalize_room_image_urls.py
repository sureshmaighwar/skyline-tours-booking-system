"""One-off: rewrite room_images.image_url to relative /media/ paths."""
from django.core.management.base import BaseCommand

from apps.rooms.media_urls import normalize_room_image_url
from apps.rooms.models import RoomImage


class Command(BaseCommand):
    help = "Normalize room_images.image_url values (strip localhost absolute URLs to /media/...)."

    def handle(self, *args, **options):
        updated = 0
        for img in RoomImage.objects.all().only("id", "image_url"):
            normalized = normalize_room_image_url(img.image_url)
            if normalized and normalized != img.image_url:
                RoomImage.objects.filter(pk=img.pk).update(image_url=normalized)
                updated += 1
        self.stdout.write(self.style.SUCCESS(f"Updated {updated} room image URL(s)."))
