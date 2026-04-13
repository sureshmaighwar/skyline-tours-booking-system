#!/usr/bin/env python
"""
Verify PostgreSQL public schema against docs/Database/FinalDB.sql expectations.

Usage (from backend directory):
  python scripts/verify_schema.py

Requires DJANGO_SETTINGS_MODULE (default: config.settings) and database configured.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any

# backend/ is cwd or on path
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.db import connection

# --- Expected core schema (derived from FinalDB.sql) ---
EXPECTED_TABLES: dict[str, frozenset[str]] = {
    "user_type": frozenset({"id", "type"}),
    "users": frozenset(
        {
            "id",
            "username",
            "email",
            "password_hash",
            "user_type_id",
            "first_name",
            "last_name",
            "phone",
            "is_active",
            "is_verified",
            "created_at",
            "updated_at",
        }
    ),
    "room_type": frozenset({"id", "type", "description"}),
    "rooms": frozenset(
        {
            "id",
            "room_number",
            "room_name",
            "room_type_id",
            "floor_number",
            "capacity",
            "max_beds",
            "area_m2",
            "bathrooms",
            "price_per_night",
            "is_available",
            "status",
        }
    ),
    "amenity": frozenset({"id", "name", "description"}),
    "room_amenity": frozenset({"room_id", "amenity_id"}),
    "platform": frozenset({"id", "name", "commission_rate"}),
    "room_platform": frozenset({"room_id", "platform_id", "price_usd"}),
    "reservation": frozenset(
        {
            "id",
            "user_id",
            "room_id",
            "platform_id",
            "check_in",
            "check_out",
            "total_payment",
            "actually_paid",
            "confirmed",
            "confirmation_date",
            "confirmed_by",
            "canceled",
            "cancelation_date",
            "canceled_by",
            "cancelation_reason",
            "cancelation_policy_rate",
            "hold",
            "holding_date",
            "held_by",
        }
    ),
    "cancelation_reason": frozenset({"id", "reason"}),
    "transaction_type": frozenset({"id", "type"}),
    "transaction_source": frozenset({"id", "source"}),
    "transactions_log": frozenset(
        {
            "id",
            "reservation_id",
            "transaction_type_id",
            "transaction_source_id",
            "amount",
            "creation_date",
            "created_by",
        }
    ),
    "door_lock": frozenset(
        {
            "id",
            "room_id",
            "lock_serial_number",
            "card_id",
            "access_code",
            "last_accessed",
            "status",
            "battery_level",
            "firmware_version",
        }
    ),
    "access_log": frozenset(
        {
            "id",
            "lock_id",
            "user_id",
            "access_time",
            "access_method",
            "success",
            "error_message",
        }
    ),
    "maintenance_schedule": frozenset(
        {
            "id",
            "room_id",
            "scheduled_by_id",
            "start_datetime",
            "end_datetime",
            "maintenance_type",
            "status",
            "notes",
        }
    ),
}

# (index_name, table_name, columns tuple) — columns order matters for composite indexes
# (canonical_index_name, table, columns) — name is for reporting; any index with same column list satisfies
REQUIRED_INDEXES: list[tuple[str, str, tuple[str, ...]]] = [
    ("idx_users_user_type", "users", ("user_type_id",)),
    ("idx_users_email", "users", ("email",)),
    ("idx_rooms_room_type", "rooms", ("room_type_id",)),
    ("idx_rooms_status", "rooms", ("status",)),
    ("idx_room_amenity_room", "room_amenity", ("room_id",)),
    ("idx_room_amenity_amenity", "room_amenity", ("amenity_id",)),
    ("idx_room_platform_room", "room_platform", ("room_id",)),
    ("idx_room_platform_platform", "room_platform", ("platform_id",)),
    ("idx_reservation_user", "reservation", ("user_id",)),
    ("idx_reservation_room", "reservation", ("room_id",)),
    ("idx_reservation_platform", "reservation", ("platform_id",)),
    ("idx_reservation_dates", "reservation", ("check_in", "check_out")),
    ("idx_transactions_log_reservation", "transactions_log", ("reservation_id",)),
    ("idx_door_lock_room", "door_lock", ("room_id",)),
    ("idx_access_log_lock", "access_log", ("lock_id",)),
    ("idx_access_log_user", "access_log", ("user_id",)),
    ("idx_maintenance_schedule_room", "maintenance_schedule", ("room_id",)),
]


EXPECTED_FKS: list[tuple[str, str, str, str]] = [
    ("users", "user_type_id", "user_type", "id"),
    ("rooms", "room_type_id", "room_type", "id"),
    ("room_amenity", "room_id", "rooms", "id"),
    ("room_amenity", "amenity_id", "amenity", "id"),
    ("room_platform", "room_id", "rooms", "id"),
    ("room_platform", "platform_id", "platform", "id"),
    ("reservation", "user_id", "users", "id"),
    ("reservation", "room_id", "rooms", "id"),
    ("reservation", "platform_id", "platform", "id"),
    ("transactions_log", "reservation_id", "reservation", "id"),
    ("transactions_log", "transaction_type_id", "transaction_type", "id"),
    ("transactions_log", "transaction_source_id", "transaction_source", "id"),
    ("door_lock", "room_id", "rooms", "id"),
    ("access_log", "lock_id", "door_lock", "id"),
    ("access_log", "user_id", "users", "id"),
    ("maintenance_schedule", "room_id", "rooms", "id"),
    ("maintenance_schedule", "scheduled_by_id", "users", "id"),
]


def _fetch_all(sql: str, params: list[Any] | None = None) -> list[tuple[Any, ...]]:
    with connection.cursor() as cursor:
        cursor.execute(sql, params or [])
        return list(cursor.fetchall())


def load_actual_columns() -> dict[str, set[str]]:
    rows = _fetch_all(
        """
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
        """
    )
    out: dict[str, set[str]] = {}
    for table, col in rows:
        out.setdefault(table, set()).add(col)
    return out


def load_actual_indexes() -> dict[tuple[str, tuple[str, ...]], set[str]]:
    """Map (table, ordered index columns) -> set of index names."""
    rows = _fetch_all(
        """
        SELECT i.relname AS index_name, t.relname AS table_name, a.attname AS column_name, k.n AS ord
        FROM pg_index x
        JOIN pg_class c ON c.oid = x.indrelid
        JOIN pg_class i ON i.oid = x.indexrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN LATERAL unnest(x.indkey) WITH ORDINALITY AS k(attnum, n) ON TRUE
        LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
        JOIN pg_class t ON t.oid = c.oid
        WHERE n.nspname = 'public' AND NOT x.indisprimary
        ORDER BY t.relname, i.relname, k.n
        """
    )
    grouped: dict[tuple[str, str], list[tuple[int, str]]] = {}
    for index_name, table_name, col_name, ord_ in rows:
        if col_name is None:
            continue
        key = (table_name, index_name)
        grouped.setdefault(key, []).append((ord_, col_name))

    result: dict[tuple[str, tuple[str, ...]], set[str]] = {}
    for (table_name, index_name), parts in grouped.items():
        parts.sort(key=lambda p: p[0])
        cols = tuple(p[1] for p in parts)
        result.setdefault((table_name, cols), set()).add(index_name)
    return result


def load_actual_fks() -> set[tuple[str, str, str, str]]:
    rows = _fetch_all(
        """
        SELECT
            kcu.table_name,
            kcu.column_name,
            ccu.table_name AS foreign_table,
            ccu.column_name AS foreign_column
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_catalog = kcu.constraint_catalog
         AND tc.constraint_schema = kcu.constraint_schema
         AND tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage ccu
          ON tc.constraint_catalog = ccu.constraint_catalog
         AND tc.constraint_schema = ccu.constraint_schema
         AND tc.constraint_name = ccu.constraint_name
        WHERE tc.table_schema = 'public'
          AND tc.constraint_type = 'FOREIGN KEY'
        """
    )
    return {(r[0], r[1], r[2], r[3]) for r in rows}


def verify() -> int:
    if connection.vendor != "postgresql":
        print("This verifier is implemented for PostgreSQL only.")
        return 2

    issues: list[str] = []
    actual_tables_cols = load_actual_columns()
    actual_indexes = load_actual_indexes()
    actual_fks = load_actual_fks()

    for table, expected_cols in EXPECTED_TABLES.items():
        if table not in actual_tables_cols:
            issues.append(f"Missing table: {table}")
            continue
        actual = actual_tables_cols[table]
        missing = expected_cols - actual
        extra = actual - expected_cols
        if missing:
            issues.append(f"Table {table} missing columns: {sorted(missing)}")
        if extra:
            issues.append(f"Table {table} extra columns (vs FinalDB core): {sorted(extra)}")

    for canonical_name, table, cols in REQUIRED_INDEXES:
        if table not in actual_tables_cols:
            issues.append(f"Cannot check index {canonical_name}: table {table} missing")
            continue
        names_for_shape = actual_indexes.get((table, cols), set())
        if not names_for_shape:
            issues.append(f"Missing index on {table}{cols} (expected like {canonical_name})")

    for fk in EXPECTED_FKS:
        if fk not in actual_fks:
            issues.append(
                f"Missing FK: {fk[0]}.{fk[1]} -> {fk[2]}.{fk[3]}"
            )

    if issues:
        print("Schema verification found discrepancies:\n")
        for line in issues:
            print(f"  - {line}")
        return 1

    print("Schema verification passed: FinalDB core tables, columns, FKs, and indexes look consistent.")
    return 0


if __name__ == "__main__":
    raise SystemExit(verify())
