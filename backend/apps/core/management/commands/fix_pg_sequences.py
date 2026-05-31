"""Repair PostgreSQL PK sequences after pg_restore or manual SQL imports."""
from django.core.management.base import BaseCommand

from apps.core.pg_sequences import IMPORT_SEQUENCE_TABLES, fix_import_related_sequences, fix_pg_serial_sequences


class Command(BaseCommand):
    help = (
        "Set PostgreSQL serial/identity sequences to MAX(id) for import-related tables. "
        "Run on VPS after pg_restore if room import commit returns 422/IntegrityError."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--tables",
            nargs="*",
            default=list(IMPORT_SEQUENCE_TABLES),
            help=f"Tables to repair (default: {' '.join(IMPORT_SEQUENCE_TABLES)})",
        )
        parser.add_argument(
            "--import-only",
            action="store_true",
            help="Shortcut for all import-related tables.",
        )

    def handle(self, *args, **options):
        if options["import_only"]:
            results = fix_import_related_sequences()
        else:
            results = fix_pg_serial_sequences(*options["tables"])
        for table, ok in results.items():
            status = "OK" if ok else "skip/fail"
            self.stdout.write(f"{table}: {status}")
        if not any(results.values()):
            self.stdout.write(
                self.style.WARNING(
                    "No sequences updated (non-PostgreSQL DB, missing sequences, or empty tables)."
                )
            )
        else:
            self.stdout.write(self.style.SUCCESS("Sequence repair finished."))
