"""
Merge CardLock MDB fields from ``CardLockInboundEvent`` when ``DoorLock`` columns are still empty.

When ``website_sync`` POSTs to ``/api/integrations/cardlock/events/``, rows land here first; the
optional direct ODBC poll fills ``door_lock`` later. This layer lets the admin API show the same
data the user sees in ``website_sync/csv_out`` without requiring both pipelines.
"""
from __future__ import annotations

import logging
from typing import Any

from .models import CardLockInboundEvent, DoorLock

logger = logging.getLogger(__name__)

CARDINFO_EVENTS_LIMIT = 350


def _serial_source_key(lock_serial: str | None) -> str:
    s = (lock_serial or "").strip()
    if s.startswith("cardlock-"):
        return s[len("cardlock-") :]
    return s


def _is_special_bld_label(raw: str) -> bool:
    bl = str(raw).lower()
    return any(x in bl for x in ("master card", "system card", "clock setting"))


def room_keys_from_bldroom(bld_room: str) -> list[str]:
    """Possible Stayline ``room_number`` keys from CardInfo ``BldRoomNo``."""
    s = " ".join(str(bld_room).split()).strip()
    if not s or _is_special_bld_label(s):
        return []
    keys: list[str] = [s]
    if "-" in s:
        suf = s.split("-")[-1].strip()
        if suf:
            keys.append(suf)
    digits = "".join(ch for ch in s if ch.isdigit())
    if digits:
        keys.append(digits)
    seen: set[str] = set()
    out: list[str] = []
    for k in keys:
        if k and k.lower() not in seen:
            seen.add(k.lower())
            out.append(k)
    return out


def build_cardinfo_lookup_from_events(limit: int = CARDINFO_EVENTS_LIMIT) -> dict[str, dict[str, Any]]:
    """
    One pass over recent CardInfo events: map lowercase room_number -> latest payload.
    Newest-first iteration so first hit wins per key.
    """
    lookup: dict[str, dict[str, Any]] = {}
    qs = CardLockInboundEvent.objects.filter(source_table="CardInfo").order_by("-created_at")[:limit]
    for ev in qs:
        data = ev.data if isinstance(ev.data, dict) else {}
        br = data.get("BldRoomNo")
        if br is None:
            continue
        for key in room_keys_from_bldroom(str(br)):
            kl = key.lower()
            if kl not in lookup:
                lookup[kl] = data
    return lookup


def latest_roominfo_payload(door_lock: DoorLock) -> dict[str, Any] | None:
    sk = _serial_source_key(door_lock.lock_serial_number)
    if not sk:
        return None
    ev = (
        CardLockInboundEvent.objects.filter(source_table="RoomInfo", source_key=sk)
        .order_by("-created_at")
        .first()
    )
    if not ev or not isinstance(ev.data, dict):
        return None
    return ev.data


def enrichment_for_door_lock(
    door_lock: DoorLock,
    *,
    cardinfo_lookup: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Values to overlay when DB fields are blank — from inbound events (website_sync).
    ``_card_id_raw_for_mask`` is internal for masking only (not exposed in API).
    """
    out: dict[str, Any] = {}
    room = door_lock.room
    if not room:
        return out

    rn = str(room.room_number or "").strip()
    rnl = rn.lower()

    # RoomInfo snapshot (matches lock serial)
    d = latest_roominfo_payload(door_lock)
    if d:
        if not (getattr(door_lock, "room_status_mdb", "") or "").strip():
            st = str(d.get("Status") or "").strip()
            if st:
                out["room_status_mdb"] = st[:64]
        cc = d.get("CardCount")
        if cc is not None and str(cc).strip() != "":
            try:
                out["mdb_card_count"] = int(cc)
            except (TypeError, ValueError):
                pass
        stype = str(d.get("sType") or "").strip()
        if stype:
            out["mdb_room_type"] = stype[:100]

    # CardInfo — guest card (bulk lookup preferred)
    cd: dict[str, Any] | None = None
    if cardinfo_lookup is not None:
        cd = cardinfo_lookup.get(rnl)
    if cd is None:
        # Fallback: rare path
        ev = (
            CardLockInboundEvent.objects.filter(source_table="CardInfo")
            .order_by("-created_at")[:80]
        )
        for e in ev:
            data = e.data if isinstance(e.data, dict) else {}
            br = data.get("BldRoomNo")
            if br is None:
                continue
            for key in room_keys_from_bldroom(str(br)):
                if key.lower() == rnl:
                    cd = data
                    break
            if cd is not None:
                break

    if cd:
        if not (getattr(door_lock, "card_holder", "") or "").strip():
            h = " ".join(str(cd.get("Holder") or "").split())
            if h:
                out["card_holder"] = h[:255]
        if not (getattr(door_lock, "mdb_card_status", "") or "").strip():
            st = str(cd.get("Status") or "").strip()
            if st:
                out["mdb_card_status"] = st[:100]
        if not (getattr(door_lock, "card_id", "") or "").strip():
            raw = str(cd.get("CardData") or "").strip()
            if raw:
                out["_card_id_raw_for_mask"] = raw[:255]

    return out


def card_id_for_masking(door_lock: DoorLock, enrichment: dict[str, Any]) -> str:
    c = (getattr(door_lock, "card_id", "") or "").strip()
    if c:
        return c
    return str(enrichment.get("_card_id_raw_for_mask") or "").strip()
