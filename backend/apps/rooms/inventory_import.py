"""
Shared room inventory import/export (Excel rate card + default 71-unit catalog).
Used by management command and admin HTTP import/preview.
"""
from __future__ import annotations

import csv
import io
import logging
import re
from decimal import Decimal, InvalidOperation
from typing import Any

from django.core.cache import cache
from django.db import transaction

from apps.core.pg_sequences import fix_import_related_sequences
from apps.bookings.models import Platform, Reservation, RoomPlatform
from apps.rooms.catalog_seed import ensure_floors_for_building, get_or_create_default_building
from apps.rooms.models import Room, RoomStatus, RoomType
from apps.rooms.views import FEATURED_ROOMS_CACHE_KEY

logger = logging.getLogger(__name__)

CatalogRow = tuple[str, int, Decimal, str, str, int, Decimal, int]

# (label, qty, usd/night, room_type, number prefix, capacity, area_m2, floor_base)
DEFAULT_INVENTORY: list[CatalogRow] = [
    ("Single room with private bathroom", 27, Decimal("25"), "Single", "S", 1, Decimal("25.0"), 1),
    ("Twin room with private bathroom", 15, Decimal("30"), "Twin", "TW", 2, Decimal("35.0"), 2),
    ("Double room with private bathroom", 15, Decimal("30"), "Double", "D", 2, Decimal("35.0"), 2),
    ("One double bedroom suite", 5, Decimal("40"), "Suite", "DS", 2, Decimal("55.0"), 3),
    ("One twin bedroom suite", 2, Decimal("40"), "Suite", "TS", 2, Decimal("55.0"), 3),
    ("Two-bedroom suite", 5, Decimal("50"), "Apartment", "2BR", 4, Decimal("70.0"), 4),
    ("Three-bedroom suite", 1, Decimal("60"), "Apartment", "3BR", 6, Decimal("85.0"), 5),
    ("Five-bedroom suite", 1, Decimal("90"), "Apartment", "5BR", 10, Decimal("120.0"), 6),
]

TYPE_MAP: dict[str, tuple[str, str, int, Decimal, int]] = {
    "single room with private bathroom": ("Single", "S", 1, Decimal("25.0"), 1),
    "twin room with private bathroom": ("Twin", "TW", 2, Decimal("35.0"), 2),
    "double room with private bathroom": ("Double", "D", 2, Decimal("35.0"), 2),
    "one double bedroom suite": ("Suite", "DS", 2, Decimal("55.0"), 3),
    "one twin bedroom suite": ("Suite", "TS", 2, Decimal("55.0"), 3),
    "two-bedroom suite": ("Apartment", "2BR", 4, Decimal("70.0"), 4),
    "three-bedroom suite": ("Apartment", "3BR", 6, Decimal("85.0"), 5),
    "five-bedroom suite": ("Apartment", "5BR", 10, Decimal("120.0"), 6),
}

FUZZY_LABEL_RULES: list[tuple[str, str]] = [
    ("single room", "single room with private bathroom"),
    ("twin room", "twin room with private bathroom"),
    ("double room", "double room with private bathroom"),
    ("one double bedroom", "one double bedroom suite"),
    ("one twin bedroom", "one twin bedroom suite"),
    ("two-bedroom", "two-bedroom suite"),
    ("two bedroom", "two-bedroom suite"),
    ("three-bedroom", "three-bedroom suite"),
    ("three bedroom", "three-bedroom suite"),
    ("five-bedroom", "five-bedroom suite"),
    ("five bedroom", "five-bedroom suite"),
]

LEGACY_ROOM_NUMBERS = frozenset({"101", "102", "201", "301", "401", "415", "501", "504"})

ALLOWED_ROOM_TYPE_LABELS = frozenset(
    {"Single", "Double", "Twin", "Suite", "Apartment", "Deluxe", "Premium"}
)

REPLACE_INVENTORY_DEFAULTS = {
    "skip_existing": False,
    "deactivate_legacy": True,
    "deactivate_non_catalog": True,
    "with_platform_prices": True,
}


def normalize_import_options(options: dict[str, Any]) -> dict[str, Any]:
    """Merge replace_inventory preset into import options."""
    opts = dict(options or {})
    if opts.pop("replace_inventory", False):
        opts = {**opts, **REPLACE_INVENTORY_DEFAULTS}
    return opts


def _normalize_label(label: str) -> str:
    s = (label or "").strip().lower()
    s = re.sub(r"[^\w\s-]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _resolve_type_meta(label: str) -> tuple[str, str, int, Decimal, int] | None:
    key = _normalize_label(label)
    if not key:
        return None
    if key in ("summary", "total units", "lowest rate", "total nightly", "total nightly revenue"):
        return None
    if key.startswith("total "):
        return None
    meta = TYPE_MAP.get(key)
    if meta:
        return meta
    for prefix, canonical in FUZZY_LABEL_RULES:
        if prefix in key:
            return TYPE_MAP.get(canonical)
    return None


def _detect_column_indices(header_row: tuple | list | None) -> tuple[int, int, int] | None:
    """Return (qty_idx, label_idx, price_idx) from header cells."""
    if not header_row:
        return None
    headers = [str(c or "").strip().lower() for c in header_row]
    qty_idx = label_idx = price_idx = None
    for i, h in enumerate(headers):
        if not h:
            continue
        if qty_idx is None and any(k in h for k in ("qty", "quantity", "units", "count")):
            qty_idx = i
        elif label_idx is None and any(k in h for k in ("room", "type", "unit", "description", "label", "name")):
            if "rate" not in h and "price" not in h:
                label_idx = i
        elif price_idx is None and any(k in h for k in ("rate", "price", "usd", "night")):
            price_idx = i
    if qty_idx is not None and label_idx is not None and price_idx is not None:
        return qty_idx, label_idx, price_idx
    return None


def _parse_row_to_catalog_entry(
    row: tuple,
    qty_idx: int,
    label_idx: int,
    price_idx: int,
) -> CatalogRow | None:
    if not row or max(qty_idx, label_idx, price_idx) >= len(row):
        return None
    qty_raw, label_raw, price_raw = row[qty_idx], row[label_idx], row[price_idx]
    label = str(label_raw or "").strip()
    if not label:
        return None
    try:
        qty = int(float(qty_raw))
    except (TypeError, ValueError):
        return None
    if qty <= 0:
        return None
    try:
        price = Decimal(str(price_raw).replace("$", "").replace(",", "").strip())
    except (InvalidOperation, TypeError):
        return None
    meta = _resolve_type_meta(label)
    if not meta:
        return None
    type_name, prefix, capacity, area_m2, floor_base = meta
    return (label, qty, price, type_name, prefix, capacity, area_m2, floor_base)


def catalog_summary_from_catalog(
    catalog: list[CatalogRow] | None,
) -> list[dict[str, Any]]:
    catalog = catalog or DEFAULT_INVENTORY
    out: list[dict[str, Any]] = []
    for label, qty, price, type_name, prefix, capacity, area_m2, floor_base in catalog:
        out.append(
            {
                "label": label,
                "qty": qty,
                "price_usd": str(price),
                "room_type": type_name,
                "prefix": prefix,
                "capacity": capacity,
                "sample_room_number": room_number(prefix, 1),
            }
        )
    return out


def sample_preview_rows(preview_rows: list[dict[str, Any]], limit: int = 12) -> list[dict[str, Any]]:
    """One sample row per catalog prefix (S, TW, D, …), then fill up to limit."""
    seen_prefixes: set[str] = set()
    picked: list[dict[str, Any]] = []
    for row in preview_rows:
        prefix = str(row.get("number_prefix") or "")
        if prefix and prefix not in seen_prefixes:
            seen_prefixes.add(prefix)
            picked.append(row)
    for row in preview_rows:
        if len(picked) >= limit:
            break
        if row not in picked:
            picked.append(row)
    return picked[:limit]


def parse_rate_spreadsheet_with_meta(upload) -> dict[str, Any]:
    """
    Parse rate workbook; returns catalog + parse_source + catalog_summary.
    Falls back to DEFAULT_INVENTORY when sheet shape is unrecognized.
    """
    name = (getattr(upload, "name", "") or "").lower()
    raw = upload.read() if hasattr(upload, "read") else upload
    if hasattr(upload, "seek"):
        upload.seek(0)

    if name.endswith(".csv"):
        catalog = _parse_csv_catalog(raw)
        source = "default_fallback" if catalog is DEFAULT_INVENTORY else "spreadsheet"
        return {
            "catalog": catalog,
            "parse_source": source,
            "catalog_summary": catalog_summary_from_catalog(catalog),
        }

    try:
        from openpyxl import load_workbook

        wb = load_workbook(filename=io.BytesIO(raw), read_only=True, data_only=True)
        sheet = wb["Room Rates"] if "Room Rates" in wb.sheetnames else wb.active
        all_rows = list(sheet.iter_rows(values_only=True))
        wb.close()
        if len(all_rows) < 2:
            raise ValueError("Sheet has no data rows")

        header = all_rows[0]
        col_indices = _detect_column_indices(header)
        data_rows = all_rows[1:]

        catalog: list[CatalogRow] = []
        if col_indices:
            qty_idx, label_idx, price_idx = col_indices
            for row in data_rows:
                entry = _parse_row_to_catalog_entry(row, qty_idx, label_idx, price_idx)
                if entry:
                    catalog.append(entry)
        else:
            for row in data_rows:
                if not row or len(row) < 3:
                    continue
                for qty_idx, label_idx, price_idx in ((0, 1, 2), (1, 0, 2)):
                    entry = _parse_row_to_catalog_entry(row, qty_idx, label_idx, price_idx)
                    if entry:
                        catalog.append(entry)
                        break

        if catalog:
            return {
                "catalog": catalog,
                "parse_source": "spreadsheet",
                "catalog_summary": catalog_summary_from_catalog(catalog),
            }
        logger.warning("Room import: no recognizable rows in spreadsheet; using DEFAULT_INVENTORY")
    except Exception as exc:
        logger.warning("Room import: spreadsheet parse failed (%s); using DEFAULT_INVENTORY", exc)

    catalog = list(DEFAULT_INVENTORY)
    return {
        "catalog": catalog,
        "parse_source": "default_fallback",
        "catalog_summary": catalog_summary_from_catalog(catalog),
    }


def parse_rate_spreadsheet(upload) -> list[CatalogRow]:
    """Backward-compatible wrapper — catalog rows only."""
    return parse_rate_spreadsheet_with_meta(upload)["catalog"]


def _parse_csv_catalog(raw: bytes) -> list[CatalogRow]:
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if len(rows) < 2:
        return list(DEFAULT_INVENTORY)
    catalog_map: dict[str, list] = {}
    for row in rows[1:]:
        if len(row) < 4:
            continue
        num, name, rtype, price_s = row[0], row[1], row[2], row[3]
        key = (name or "").strip().lower()
        if not key:
            continue
        catalog_map.setdefault(key, {"name": name.strip(), "type": rtype.strip(), "price": price_s, "count": 0})
        catalog_map[key]["count"] += 1
    return list(DEFAULT_INVENTORY)


def upsert_room_types_from_catalog(
    catalog: list[CatalogRow] | None = None,
) -> int:
    """Create/update room types with default price and metadata from rate card rows."""
    catalog = catalog or DEFAULT_INVENTORY
    meta_by_type: dict[str, dict[str, Any]] = {}
    order = 0
    for label, _qty, price, type_name, _prefix, capacity, area_m2, floor_base in catalog:
        if type_name in meta_by_type:
            continue
        order += 1
        meta_by_type[type_name] = {
            "default_price_usd": price,
            "description": label,
            "default_capacity": capacity,
            "default_area_m2": area_m2,
            "default_floor_number": floor_base,
            "sort_order": order,
        }
    count = 0
    for type_name, fields in meta_by_type.items():
        rt, _ = RoomType.objects.get_or_create(type=type_name)
        for key, val in fields.items():
            setattr(rt, key, val)
        rt.save()
        count += 1
    return count


def room_number(prefix: str, index: int) -> str:
    return f"{prefix}{index:02d}"


def planned_room_numbers(
    catalog: list[CatalogRow] | None = None,
) -> frozenset[str]:
    """Room numbers that the import catalog will create or update."""
    return frozenset(r["room_number"] for r in expand_inventory_rows(catalog))


def count_non_catalog_listed(
    catalog: list[CatalogRow] | None = None,
) -> int:
    """Listed rooms whose room_number is not part of the import catalog (e.g. 5041, 6036)."""
    planned = planned_room_numbers(catalog)
    return Room.objects.filter(is_available=True).exclude(room_number__in=planned).count()


def deactivate_non_catalog_rooms(
    catalog: list[CatalogRow] | None = None,
) -> int:
    """Unlist all currently listed rooms outside the import catalog."""
    planned = planned_room_numbers(catalog)
    return Room.objects.filter(is_available=True).exclude(room_number__in=planned).update(is_available=False)


def detach_room_types_from_non_catalog(
    catalog: list[CatalogRow] | None = None,
) -> int:
    """Clear room_type on rooms whose room_number is not in the import catalog."""
    planned = planned_room_numbers(catalog)
    return (
        Room.objects.exclude(room_number__in=planned)
        .exclude(room_type__isnull=True)
        .update(room_type=None)
    )


def catalog_type_names(catalog: list[CatalogRow] | None = None) -> frozenset[str]:
    catalog = catalog or DEFAULT_INVENTORY
    return frozenset(row[3] for row in catalog)


def prune_empty_non_catalog_types(
    catalog: list[CatalogRow] | None = None,
) -> list[str]:
    """Delete room types with zero rooms that are not in the current import catalog."""
    allowed = catalog_type_names(catalog)
    removed: list[str] = []
    for rt in RoomType.objects.exclude(type__in=allowed):
        if rt.rooms.exists():
            continue
        removed.append(rt.type)
        try:
            rt.delete()
        except Exception:
            logger.warning("Could not delete orphan room type %s during import", rt.type, exc_info=True)
    return removed


def expand_inventory_rows(
    catalog: list[CatalogRow] | None = None,
) -> list[dict[str, Any]]:
    """Flatten catalog into one dict per sellable unit."""
    catalog = catalog or DEFAULT_INVENTORY
    rows: list[dict[str, Any]] = []
    for label, qty, price, type_name, prefix, capacity, area_m2, floor_base in catalog:
        for i in range(1, qty + 1):
            rows.append(
                {
                    "room_number": room_number(prefix, i),
                    "number_prefix": prefix,
                    "room_name": label,
                    "room_type": type_name,
                    "websites_price_per_night": price,
                    "capacity": capacity,
                    "max_beds": max(1, capacity // 2),
                    "area_m2": area_m2,
                    "bathrooms": 1 if capacity <= 2 else 2,
                    "floor_number": floor_base,
                }
            )
    return rows


def preview_inventory_import(
    *,
    catalog: list[CatalogRow] | None = None,
    skip_existing: bool = True,
    deactivate_legacy: bool = False,
    deactivate_non_catalog: bool = False,
    parse_source: str | None = None,
    catalog_summary: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    rows = expand_inventory_rows(catalog)
    created = updated = skipped = 0
    preview_rows: list[dict[str, Any]] = []
    for spec in rows:
        num = spec["room_number"]
        existing = Room.objects.filter(room_number=num).first()
        if existing and skip_existing:
            action = "skip"
            skipped += 1
        elif existing:
            action = "update"
            updated += 1
        else:
            action = "create"
            created += 1
        preview_rows.append(
            {
                **spec,
                "websites_price_per_night": str(spec["websites_price_per_night"]),
                "action": action,
                "existing_id": existing.pk if existing else None,
            }
        )
    legacy_count = 0
    if deactivate_legacy:
        legacy_count = Room.objects.filter(room_number__in=LEGACY_ROOM_NUMBERS, is_available=True).count()
    non_catalog_count = count_non_catalog_listed(catalog) if deactivate_non_catalog else 0
    return {
        "total_planned": len(rows),
        "created": created,
        "updated": updated,
        "skipped": skipped,
        "legacy_deactivated": legacy_count if deactivate_legacy else 0,
        "non_catalog_deactivated": non_catalog_count,
        "parse_source": parse_source or "unknown",
        "catalog_summary": catalog_summary or catalog_summary_from_catalog(catalog),
        "rows": preview_rows[:500],
        "sample_rows": sample_preview_rows(preview_rows),
    }


def merge_import_commit_options(
    cached_options: dict[str, Any] | None,
    request_options: dict[str, Any] | None,
) -> dict[str, Any]:
    """Merge cached preview options with options re-sent on commit (commit wins)."""
    merged: dict[str, Any] = dict(cached_options or {})
    if request_options:
        merged.update(request_options)
    return normalize_import_options(merged)


def import_replace_mode(options: dict[str, Any]) -> bool:
    """True when commit should unlist non-catalog rooms and reconcile types."""
    return bool(options.get("deactivate_non_catalog") or options.get("replace_inventory"))


def commit_options_from_kwargs(
    *,
    options: dict[str, Any] | None = None,
    skip_existing: bool = True,
    deactivate_legacy: bool = False,
    deactivate_non_catalog: bool = False,
    with_platform_prices: bool = False,
    replace_inventory: bool = False,
) -> dict[str, Any]:
    """Build normalized commit options from an options dict and/or legacy kwargs."""
    if options is not None:
        raw = dict(options)
    else:
        raw = {
            "skip_existing": skip_existing,
            "deactivate_legacy": deactivate_legacy,
            "deactivate_non_catalog": deactivate_non_catalog,
            "with_platform_prices": with_platform_prices,
            "replace_inventory": replace_inventory,
        }
    opts = normalize_import_options(raw)
    if import_replace_mode(raw) and not opts.get("deactivate_non_catalog"):
        opts["deactivate_non_catalog"] = True
    return opts


@transaction.atomic
def commit_inventory_import(
    *,
    catalog: list[CatalogRow] | None = None,
    options: dict[str, Any] | None = None,
    skip_existing: bool = True,
    deactivate_legacy: bool = False,
    deactivate_non_catalog: bool = False,
    with_platform_prices: bool = False,
    replace_inventory: bool = False,
) -> dict[str, Any]:
    opts = commit_options_from_kwargs(
        options=options,
        skip_existing=skip_existing,
        deactivate_legacy=deactivate_legacy,
        deactivate_non_catalog=deactivate_non_catalog,
        with_platform_prices=with_platform_prices,
        replace_inventory=replace_inventory,
    )
    skip_existing = opts["skip_existing"]
    deactivate_legacy = opts["deactivate_legacy"]
    deactivate_non_catalog = opts["deactivate_non_catalog"]
    with_platform_prices = opts["with_platform_prices"]

    try:
        fix_import_related_sequences()
    except Exception:
        logger.warning("Could not repair PostgreSQL sequences before import", exc_info=True)

    catalog = catalog or DEFAULT_INVENTORY
    preview = preview_inventory_import(
        catalog=catalog,
        skip_existing=skip_existing,
        deactivate_legacy=deactivate_legacy,
        deactivate_non_catalog=deactivate_non_catalog,
    )
    types_upserted = upsert_room_types_from_catalog(catalog)
    default_building = get_or_create_default_building()
    floor_nums = {row["floor_number"] for row in expand_inventory_rows(catalog)}
    ensure_floors_for_building(default_building, floor_nums)

    available_status = RoomStatus.objects.filter(status="available").first()
    if not available_status:
        available_status, _ = RoomStatus.objects.get_or_create(status="available")

    platform = None
    if with_platform_prices:
        platform, _ = Platform.objects.get_or_create(
            name="Official Website",
            defaults={
                "description": "Direct bookings from official website",
                "commission_rate": Decimal("0"),
                "usd_exchange_rate": Decimal("1"),
                "is_active": True,
            },
        )

    created = updated = skipped = 0
    for spec in expand_inventory_rows(catalog):
        rt = RoomType.objects.filter(type=spec["room_type"]).first()
        if not rt:
            rt, _ = RoomType.objects.get_or_create(type=spec["room_type"])
        existing = Room.objects.filter(room_number=spec["room_number"]).first()
        if existing and skip_existing:
            skipped += 1
            continue
        room_name = spec["room_name"] or f"Room {spec['room_number']}"
        defaults = {
            "room_name": room_name,
            "room_type": rt,
            "building": default_building,
            "floor_number": spec["floor_number"],
            "capacity": spec["capacity"],
            "max_beds": spec["max_beds"],
            "area_m2": spec["area_m2"],
            "bathrooms": spec["bathrooms"],
            "websites_price_per_night": spec["websites_price_per_night"],
            "is_available": True,
            "room_status": available_status,
        }
        room, was_created = Room.objects.update_or_create(room_number=spec["room_number"], defaults=defaults)
        if was_created:
            created += 1
        else:
            updated += 1
        if platform:
            RoomPlatform.objects.update_or_create(
                room=room,
                platform=platform,
                defaults={
                    "platform_price_usd": spec["websites_price_per_night"],
                    "usd_exchange_rate": Decimal("1"),
                    "description": spec["room_name"],
                    "is_active": True,
                },
            )

    legacy_deactivated = 0
    if deactivate_legacy:
        legacy_deactivated = Room.objects.filter(room_number__in=LEGACY_ROOM_NUMBERS).update(is_available=False)

    non_catalog_deactivated = 0
    types_detached = 0
    if deactivate_non_catalog:
        non_catalog_deactivated = deactivate_non_catalog_rooms(catalog)
        types_detached = detach_room_types_from_non_catalog(catalog)

    orphan_types_removed: list[str] = []
    if import_replace_mode(opts):
        orphan_types_removed = prune_empty_non_catalog_types(catalog)

    cache.delete(FEATURED_ROOMS_CACHE_KEY)
    try:
        from apps.admin.room_inventory_signals import broadcast_admin_inventory_changed

        broadcast_admin_inventory_changed("import")
    except Exception:
        pass

    replace_mode = import_replace_mode(opts)
    return {
        "created": created,
        "updated": updated,
        "skipped": skipped,
        "legacy_deactivated": legacy_deactivated,
        "non_catalog_deactivated": non_catalog_deactivated,
        "types_detached": types_detached,
        "orphan_types_removed": orphan_types_removed,
        "types_upserted": types_upserted,
        "total_planned": preview["total_planned"],
        "replace_inventory": replace_mode,
    }


def export_rooms_csv(queryset=None) -> str:
    queryset = queryset or Room.objects.select_related("room_type", "room_status").order_by(
        "floor_number", "room_number"
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "id",
            "room_number",
            "room_name",
            "room_type",
            "floor_number",
            "capacity",
            "price_usd",
            "status",
            "is_available",
        ]
    )
    for r in queryset:
        writer.writerow(
            [
                r.pk,
                r.room_number,
                r.room_name or "",
                r.room_type.type if r.room_type_id else "",
                r.floor_number,
                r.capacity,
                r.websites_price_per_night,
                r.room_status.status if r.room_status_id else "",
                r.is_available,
            ]
        )
    return buf.getvalue()


def rooms_with_active_reservations(room_ids: list[int]) -> list[int]:
    if not room_ids:
        return []
    return list(
        Reservation.objects.filter(canceled=False, room_id__in=room_ids)
        .values_list("room_id", flat=True)
        .distinct()
    )
