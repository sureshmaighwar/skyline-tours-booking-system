"""Seed 71 rooms with USD prices — delegates to apps.rooms.inventory_import."""
from django.core.management.base import BaseCommand

from apps.rooms.inventory_import import (
    DEFAULT_INVENTORY,
    commit_inventory_import,
    preview_inventory_import,
)


class Command(BaseCommand):
    help = "Seed 71 rooms with USD prices from the corrected room-rates spreadsheet."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--deactivate-legacy", action="store_true")
        parser.add_argument(
            "--deactivate-non-catalog",
            action="store_true",
            help="Unlist listed rooms whose room_number is not in the import catalog (e.g. 5041, 6036).",
        )
        parser.add_argument("--with-platform-prices", action="store_true")
        parser.add_argument("--skip-existing", action="store_true", default=True)
        parser.add_argument("--no-skip-existing", action="store_false", dest="skip_existing")

    def handle(self, *args, **options):
        if options["dry_run"]:
            preview = preview_inventory_import(
                catalog=DEFAULT_INVENTORY,
                skip_existing=options["skip_existing"],
                deactivate_legacy=options["deactivate_legacy"],
                deactivate_non_catalog=options["deactivate_non_catalog"],
            )
            self.stdout.write(self.style.NOTICE(f"DRY RUN — {preview['total_planned']} units planned"))
            self.stdout.write(
                f"create={preview['created']} update={preview['updated']} skip={preview['skipped']} "
                f"non_catalog_off={preview.get('non_catalog_deactivated', 0)}"
            )
            return
        result = commit_inventory_import(
            catalog=DEFAULT_INVENTORY,
            skip_existing=options["skip_existing"],
            deactivate_legacy=options["deactivate_legacy"],
            deactivate_non_catalog=options["deactivate_non_catalog"],
            with_platform_prices=options["with_platform_prices"],
        )
        self.stdout.write(self.style.SUCCESS(str(result)))
