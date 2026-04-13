#!/usr/bin/env python
"""
Verify FinalDB / new_schema tables and sample data after migrations + seed_data.

Run from repository root or from `backend/`:

  cd skyline_booking/backend
  python scripts/verify_migration.py

Environment:
  VERIFY_STRICT_COUNTS=1  - fail if ORM counts are below documented minima (default on).
  VERIFY_SKIP_PG_META=1   - skip pg_indexes / information_schema.triggers (e.g. non-Postgres).
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

# backend/ as cwd for Django (settings, .env)
_BACKEND_ROOT = Path(__file__).resolve().parent.parent
os.chdir(_BACKEND_ROOT)
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.db import connection

# --- 14 domain tables (prompt_10); names match Model.Meta.db_table ---
EXPECTED_TABLES = [
    "user_types",
    "users",
    "room_status",
    "room_type",
    "buildings",
    "rooms",
    "room_images",
    "platforms",
    "room_platforms",
    "cancelation_reasons",
    "reservations",
    "transaction_types",
    "transaction_sources",
    "transactions_log",
]

# Minimum counts after `python manage.py seed_data` (actual totals may be higher).
MIN_COUNTS = {
    "user_types": 7,  # UserRole choices
    "users": 8,
    "rooms": 8,
    "reservations": 5,
}


def verify_tables() -> bool:
    """Verify all expected tables exist (PostgreSQL pg_tables or Django introspection)."""
    names = set(connection.introspection.table_names())
    missing = [t for t in EXPECTED_TABLES if t not in names]
    if missing:
        print(f"[FAIL] Missing tables: {missing}")
        return False
    print(f"[OK] All {len(EXPECTED_TABLES)} expected tables exist (introspection)")
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT tablename FROM pg_tables
                WHERE schemaname = 'public'
                ORDER BY tablename
                """
            )
            pg_names = {row[0] for row in cursor.fetchall()}
        missing_pg = [t for t in EXPECTED_TABLES if t not in pg_names]
        if missing_pg:
            print(f"[FAIL] PostgreSQL pg_tables missing: {missing_pg}")
            return False
    return True


def verify_data() -> bool:
    """Verify ORM-readable rows meet minimum seed expectations."""
    from apps.accounts.models import User, UserType
    from apps.bookings.models import Reservation
    from apps.rooms.models import Room

    counts = {
        "user_types": UserType.objects.count(),
        "users": User.objects.count(),
        "rooms": Room.objects.count(),
        "reservations": Reservation.objects.count(),
    }
    strict = os.environ.get("VERIFY_STRICT_COUNTS", "1") == "1"
    ok = True
    for key, n in counts.items():
        need = MIN_COUNTS[key]
        status = "[OK]" if n >= need else "[FAIL]"
        print(f"{status} {key}: {n} (minimum after seed: {need})")
        if strict and n < need:
            ok = False
    if not ok:
        print("   Hint: run `python manage.py seed_data` after migrate.")
    return ok


def verify_indexes() -> bool:
    """List index count on public schema (PostgreSQL)."""
    if connection.vendor != "postgresql":
        print("[SKIP] Skipping pg_indexes (not PostgreSQL)")
        return True
    if os.environ.get("VERIFY_SKIP_PG_META") == "1":
        print("[SKIP] Skipping pg_indexes (VERIFY_SKIP_PG_META=1)")
        return True
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT indexname, tablename FROM pg_indexes
            WHERE schemaname = 'public'
            ORDER BY tablename, indexname
            """
        )
        indexes = cursor.fetchall()
    print(f"[OK] Found {len(indexes)} indexes on public (pg_indexes)")
    return True


def verify_triggers() -> bool:
    """List triggers in public (PostgreSQL information_schema)."""
    if connection.vendor != "postgresql":
        print("[SKIP] Skipping triggers metadata (not PostgreSQL)")
        return True
    if os.environ.get("VERIFY_SKIP_PG_META") == "1":
        print("[SKIP] Skipping triggers (VERIFY_SKIP_PG_META=1)")
        return True
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT trigger_name, event_object_table
            FROM information_schema.triggers
            WHERE trigger_schema = 'public'
            """
        )
        triggers = cursor.fetchall()
    print(f"[OK] Found {len(triggers)} triggers in public (information_schema)")
    if triggers:
        by_table: dict[str, int] = {}
        for _name, table in triggers:
            by_table[table] = by_table.get(table, 0) + 1
        top = sorted(by_table.items(), key=lambda x: -x[1])[:8]
        print(f"   Sample tables with triggers: {top}")
    return True


def main() -> int:
    print("=" * 50)
    print("DATABASE MIGRATION VERIFICATION")
    print("=" * 50)
    print(f"Django DB vendor: {connection.vendor}")
    print(f"Database: {connection.settings_dict.get('NAME')}")
    print()

    ok = True
    ok = verify_tables() and ok
    print()
    ok = verify_data() and ok
    print()
    ok = verify_indexes() and ok
    print()
    ok = verify_triggers() and ok

    print()
    print("=" * 50)
    if ok:
        print("VERIFICATION COMPLETE - PASS")
    else:
        print("VERIFICATION COMPLETE - FAIL")
    print("=" * 50)
    print()
    print("API smoke tests (server running on localhost:8000):")
    print("  Ledger payment URL is POST /api/transactions/create/ (not /api/payments/create/).")
    print("  See scripts/VERIFY_MIGRATION.md for curl examples.")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
