"""Repair PostgreSQL identity/serial sequences after pg_restore or bulk imports."""
from __future__ import annotations

import logging

from django.db import connection

logger = logging.getLogger(__name__)

# Allowlist only — used in SQL identifier positions.
IMPORT_SEQUENCE_TABLES: tuple[str, ...] = (
    "rooms",
    "room_platforms",
    "room_type",
    "platforms",
    "buildings",
    "building_floors",
)


def fix_pg_serial_sequence(table: str, column: str = "id") -> bool:
    """
    Set sequence for ``table.column`` to MAX(id) so the next INSERT gets a fresh PK.
    No-op on non-PostgreSQL backends. ``table`` must be in IMPORT_SEQUENCE_TABLES.
    """
    if connection.vendor != "postgresql":
        return False
    if table not in IMPORT_SEQUENCE_TABLES:
        raise ValueError(f"Unsupported table for sequence repair: {table!r}")

    with connection.cursor() as cursor:
        cursor.execute(f"SELECT COALESCE(MAX({column}), 0) FROM {table}")
        max_id = cursor.fetchone()[0]
        cursor.execute("SELECT pg_get_serial_sequence(%s, %s)", [table, column])
        row = cursor.fetchone()
        seq_name = row[0] if row else None
        if not seq_name:
            logger.debug("No serial sequence for %s.%s", table, column)
            return False
        if max_id == 0:
            cursor.execute("SELECT setval(%s, 1, false)", [seq_name])
        else:
            cursor.execute("SELECT setval(%s, %s, true)", [seq_name, max_id])
    logger.info("Fixed PostgreSQL sequence for %s.%s (max_id=%s)", table, column, max_id)
    return True


def fix_pg_serial_sequences(*tables: str) -> dict[str, bool]:
    """Repair sequences for each table; unknown names are skipped with a warning."""
    results: dict[str, bool] = {}
    for table in tables:
        if table not in IMPORT_SEQUENCE_TABLES:
            logger.warning("Skipping unknown table for sequence repair: %s", table)
            results[table] = False
            continue
        try:
            results[table] = fix_pg_serial_sequence(table)
        except Exception:
            logger.warning("Failed to fix sequence for %s", table, exc_info=True)
            results[table] = False
    return results


def fix_import_related_sequences() -> dict[str, bool]:
    """Sequences touched by room inventory import (rooms, platforms, types, floors)."""
    return fix_pg_serial_sequences(*IMPORT_SEQUENCE_TABLES)
