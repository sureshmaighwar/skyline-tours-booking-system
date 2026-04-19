"""
Poll CardLock ``RoomInfo`` / ``CardInfo`` from a local ``.mdb`` via ODBC (same shape as ``website_sync/agent.py``).

When ``CARDLOCK_DATABASE_PATH`` is set, Celery (or ``manage.py sync_cardlock_mdb``) can update ``DoorLock``
without running the separate ``website_sync`` agent. Push ingest via HTTP remains supported.
"""
from __future__ import annotations

import logging
from collections import defaultdict
from pathlib import Path
from typing import Any

from django.conf import settings
from django.db.utils import OperationalError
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

CARDINFO_SQL = """
SELECT
  ID,
  CardData,
  Holder,
  GongHao,
  BeiZhu,
  Status,
  OffLine,
  [Operator] AS OperatorName,
  BldRoomNo,
  FKTime,
  GoTime
FROM [CardInfo]
ORDER BY ID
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


def _row_to_dict(cursor, row, columns: list[str]) -> dict[str, Any]:
    item: dict[str, Any] = {}
    for name, value in zip(columns, row):
        if hasattr(value, "isoformat"):
            item[name] = value.isoformat() if value else None
        else:
            item[name] = value
    return item


def _fetch_roominfo(cursor) -> list[dict[str, Any]]:
    rows = cursor.execute(ROOMINFO_SQL).fetchall()
    columns = [c[0] for c in cursor.description]
    return [_row_to_dict(cursor, row, columns) for row in rows]


def _fetch_cardinfo(cursor) -> list[dict[str, Any]]:
    rows = cursor.execute(CARDINFO_SQL).fetchall()
    columns = [c[0] for c in cursor.description]
    return [_row_to_dict(cursor, row, columns) for row in rows]


def _is_special_card_room_label(raw: str) -> bool:
    x = (raw or "").lower()
    return any(s in x for s in ("master card", "system card", "clock setting"))


def _find_room_from_bld_room_no(raw: Any) -> Room | None:
    """Map CardLock ``BldRoomNo`` (e.g. ``1-102``) to ``rooms.Room``."""
    s = " ".join(str(raw or "").split()).strip()
    if not s or _is_special_card_room_label(s):
        return None
    r = Room.objects.filter(room_number__iexact=s).first()
    if r:
        return r
    if "-" in s:
        suf = s.split("-")[-1].strip()
        if suf:
            r = Room.objects.filter(room_number__iexact=suf).first()
            if r:
                return r
    digits = "".join(ch for ch in s if ch.isdigit())
    if digits:
        return Room.objects.filter(room_number__iexact=digits).first()
    return None


def _fk_sort_key(row: dict[str, Any]) -> str:
    v = row.get("FKTime")
    if v is None:
        return ""
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return str(v)


def _pick_best_card_row(rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    if not rows:
        return None
    lst = sorted(rows, key=_fk_sort_key, reverse=True)
    non_erased = [r for r in lst if str(r.get("Status") or "").strip() not in ("Erased", "")]
    return non_erased[0] if non_erased else lst[0]


def sync_roominfo_from_access_db(
    db_path: str | None = None,
    *,
    password: str | None = None,
    driver: str | None = None,
) -> dict[str, Any]:
    """
    Upsert ``DoorLock`` from ``RoomInfo`` + latest guest ``CardInfo`` per room.

    Requires migration ``0003_door_lock_mdb_metadata`` for ``card_holder`` / ``mdb_card_status`` / ``room_status_mdb``.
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
        rows = _fetch_roominfo(cursor)
        try:
            card_rows = _fetch_cardinfo(cursor)
        except Exception:
            logger.exception("CardInfo read failed; continuing with RoomInfo only")
            card_rows = []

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
        room_st = str(row.get("Status") or "").strip()[:64]

        try:
            DoorLock.objects.update_or_create(
                room=room,
                defaults={
                    "lock_serial_number": serial,
                    "status": lock_status,
                    "last_accessed": now,
                    "room_status_mdb": room_st,
                },
            )
        except OperationalError as exc:
            logger.exception(
                "CardLock MDB: door_lock missing columns (run: python manage.py migrate door_locks): %s",
                exc,
            )
            return {
                "success": False,
                "error": "migrate_door_locks_required",
                "detail": str(exc),
                "path": str(path),
            }
        updated += 1

    card_updates = 0
    if card_rows:
        by_room: dict[int, list[dict[str, Any]]] = defaultdict(list)
        for crow in card_rows:
            rm = _find_room_from_bld_room_no(crow.get("BldRoomNo"))
            if not rm:
                continue
            by_room[rm.pk].append(crow)

        for rid, lst in by_room.items():
            pick = _pick_best_card_row(lst)
            if not pick:
                continue
            room = Room.objects.filter(pk=rid).first()
            if not room:
                continue
            card_data = str(pick.get("CardData") or "").strip()
            holder = " ".join(str(pick.get("Holder") or "").split())[:255]
            st = str(pick.get("Status") or "").strip()[:100]
            if not card_data:
                continue
            try:
                card_updates += DoorLock.objects.filter(room=room).update(
                    card_id=card_data[:255],
                    card_holder=holder,
                    mdb_card_status=st,
                )
            except OperationalError as exc:
                logger.exception("CardLock MDB CardInfo update failed: %s", exc)
                return {
                    "success": False,
                    "error": "migrate_door_locks_required",
                    "detail": str(exc),
                    "path": str(path),
                }

    result = {
        "success": True,
        "roominfo_rows": len(rows),
        "door_locks_upserted": updated,
        "skipped_no_room": skipped_no_room,
        "cardinfo_rows": len(card_rows),
        "door_locks_card_updated": card_updates,
        "path": str(path),
    }
    logger.info("CardLock MDB poll: %s", result)
    return result


def load_roominfo_rows_from_mdb(
    db_path: str | None = None,
    *,
    password: str | None = None,
    driver: str | None = None,
) -> list[dict[str, Any]]:
    """
    Read all ``[RoomInfo]`` rows from the CardLock ``.mdb`` (same query as sync).

    Used by ``seed_rooms_from_cardlock_mdb`` to align Stayline ``rooms`` with CardLock.
    """
    db_path = (db_path or getattr(settings, "CARDLOCK_DATABASE_PATH", "") or "").strip()
    if not db_path:
        raise ValueError("CARDLOCK_DATABASE_PATH is not set and no db_path was passed.")

    path = Path(db_path).expanduser()
    if not path.is_file():
        raise FileNotFoundError(str(path))

    password = password if password is not None else getattr(
        settings, "CARDLOCK_DATABASE_PASSWORD", "pradlock"
    )
    driver = (driver if driver is not None else getattr(
        settings, "CARDLOCK_ODBC_DRIVER", "Microsoft Access Driver (*.mdb, *.accdb)"
    )).strip()

    with _connect_mdb(path, password, driver) as conn:
        return _fetch_roominfo(conn.cursor())
