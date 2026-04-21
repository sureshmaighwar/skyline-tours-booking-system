"""Helpers for internal ops emails when the room catalog changes in admin."""


def room_catalog_snapshot(room):
    """Human-readable comparable fields (after select_related room_type, room_status, building)."""
    rt = ""
    if getattr(room, "room_type_id", None) and getattr(room, "room_type", None):
        rt = (room.room_type.type or "").strip()
    rs = ""
    if getattr(room, "room_status_id", None) and getattr(room, "room_status", None):
        rs = (getattr(room.room_status, "status", None) or "").strip()
    bname = ""
    if getattr(room, "building_id", None) and getattr(room, "building", None):
        bname = (getattr(room.building, "building_name", None) or "").strip()
    return {
        "room_number": room.room_number,
        "room_name": (room.room_name or "").strip(),
        "floor_number": room.floor_number,
        "capacity": room.capacity,
        "websites_price_per_night": str(room.websites_price_per_night),
        "room_type": rt,
        "room_status": rs,
        "building": bname or (str(room.building_id) if room.building_id else ""),
        "is_available": bool(room.is_available),
    }


def room_catalog_diff_lines(before: dict, after: dict) -> list[str]:
    labels = {
        "room_number": "Room number",
        "room_name": "Name",
        "floor_number": "Floor",
        "capacity": "Capacity",
        "websites_price_per_night": "Website rate / night",
        "room_type": "Room type",
        "room_status": "Status",
        "building": "Building",
        "is_available": "Listed available",
    }
    lines = []
    for key, label in labels.items():
        a, b = before.get(key), after.get(key)
        if a != b:
            lines.append(f"{label}: {a!r} -> {b!r}")
    return lines
