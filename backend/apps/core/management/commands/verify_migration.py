"""
Run database migration verification (tables, seed minima, PostgreSQL indexes/triggers).

  python manage.py verify_migration
  python manage.py verify_migration --no-strict-counts
  python manage.py verify_migration --skip-pg-meta
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Verify new_schema tables and seed data (wrapper for scripts/verify_migration.py)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--no-strict-counts",
            action="store_true",
            help="Set VERIFY_STRICT_COUNTS=0 (warn only on low counts).",
        )
        parser.add_argument(
            "--skip-pg-meta",
            action="store_true",
            help="Set VERIFY_SKIP_PG_META=1 (skip pg_indexes / triggers listing).",
        )

    def handle(self, *args, **options):
        backend_root = Path(__file__).resolve().parents[4]
        script = backend_root / "scripts" / "verify_migration.py"
        if not script.is_file():
            raise CommandError(f"Missing verification script: {script}")

        env = os.environ.copy()
        if options["no_strict_counts"]:
            env["VERIFY_STRICT_COUNTS"] = "0"
        if options["skip_pg_meta"]:
            env["VERIFY_SKIP_PG_META"] = "1"

        self.stdout.write(f"Running: {sys.executable} {script}")
        proc = subprocess.run(
            [sys.executable, str(script)],
            cwd=str(backend_root),
            env=env,
            capture_output=True,
            text=True,
        )
        if proc.stdout:
            self.stdout.write(proc.stdout)
        if proc.stderr:
            self.stderr.write(proc.stderr)
        if proc.returncode != 0:
            raise CommandError("verify_migration exited with errors")
        self.stdout.write(self.style.SUCCESS("verify_migration completed successfully"))
