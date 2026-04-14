"""
Poll CardLock ``RoomInfo`` from a local ``.mdb`` via ODBC (same shape as ``website_sync/agent.py``).

When ``CARDLOCK_DATABASE_PATH`` is set, Celery (or a management command) can update ``DoorLock``
without running the separate ``website_sync`` agent. Push ingest via HTTP remains supported.
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from django.conf import settings
from django.utils import timezone

from apps.rooms.models import Room

from .models import DoorLock, LockStatus

logger = logging.getLogger(__name__)

ROOMINFO_SQL = """
SELECT
  BldNo,
  FlrNo,
  RomID,
  RoomNo,
  sType,
  Status,
  Price,
  Dai,
  CardCount,
  MaxCards,
  BeiZhu,
  ReservCkIn,
  FirstCkOut,
  HourRateStartup,
  HourRatePrice,
  OffLine
FROM [RoomInfo]
ORDER BY BldNo, FlrNo, RomID
"""


def _connect_mdb(db_path: Path, password: str, driver: str):
    try:
        import pyodbc
    except ImportError as exc:
        raise RuntimeError(
            "pyodbc is required for CardLock MDB polling. Install with: pip install pyodbc"
        ) from exc

    conn_str = f"DRIVER={{{driver}}};DBQ={db_path};PWD={password};"
    return pyodbc.connect(conn_str, timeout=10)


def _fetch_all_dicts(cursor) -> list[dict[str, Any]]:
    rows = cursor.execute(ROOMINFO_SQL).fetchall()
    columns = [c[0] for c in cursor.description]
    out: list[dict[str, Any]] = []
    for row in rows:
        item = {}
        for name, value in zip(columns, row):
            if hasattr(value, "isoformat"):
                item[name] = value.isoformat() if value else None
            else:
                item[name] = value
        out.append(item)
    return out


def sync_roominfo_from_access_db(
    db_path: str | None = None,
    *,
    password: str | None = None,
    driver: str | None = None,
) -> dict[str, Any]:
    """
    Upsert ``DoorLock`` rows from ``RoomInfo`` (``RoomNo`` + ``OffLine``), matching ``website_sync`` semantics.

    Does not mark unrelated locks offline if the DB is unreachable — callers log and retry instead.
    """
    db_path = (db_path or getattr(settings, "CARDLOCK_DATABASE_PATH", "") or "").strip()
    if not db_path:
        return {"skipped": True, "reason": "CARDLOCK_DATABASE_PATH not set"}

    path = Path(db_path).expanduser()
    if not path.is_file():
        return {"skipped": True, "reason": "database file not found", "path": str(path)}

    password = password if password is not None else getattr(
        settings, "CARDLOCK_DATABASE_PASSWORD", "pradlock"
    )
    driver = (driver if driver is not None else getattr(
        settings, "CARDLOCK_ODBC_DRIVER", "Microsoft Access Driver (*.mdb, *.accdb)"
    )).strip()

    updated = 0
    skipped_no_room = 0
    now = timezone.now()

    with _connect_mdb(path, password, driver) as conn:
        cursor = conn.cursor()
        rows = _fetch_all_dicts(cursor)

    for row in rows:
        room_no = row.get("RoomNo")
        if room_no is None:
            skipped_no_room += 1
            continue
        room_no_str = str(room_no).strip()
        if not room_no_str:
            skipped_no_room += 1
            continue

        room = Room.objects.filter(room_number__iexact=room_no_str).first()
        if not room:
            logger.warning(
                "CardLock MDB RoomInfo: no Stayline room for RoomNo=%r",
                room_no_str,
            )
            skipped_no_room += 1
            continue

        bld = row.get("BldNo")
        flr = row.get("FlrNo")
        rom = row.get("RomID")
        source_key = f"{bld}-{flr}-{rom}"
        serial = f"cardlock-{source_key}"

        offline = bool(row.get("OffLine"))
        lock_status = LockStatus.INACTIVE if offline else LockStatus.ACTIVE

        DoorLock.objects.update_or_create(
            room=room,
            defaults={
                "lock_serial_number": serial,
                "status": lock_status,
                "last_accessed": now,
            },
        )
        updated += 1

    result = {
        "success": True,
        "roominfo_rows": len(rows),
        "door_locks_upserted": updated,
        "skipped_no_room": skipped_no_room,
        "path": str(path),
    }
    logger.info("CardLock MDB RoomInfo poll: %s", result)
    return result
