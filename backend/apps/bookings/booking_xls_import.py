"""
Import Booking.com-style spreadsheet exports into reservations via ``ota_booking_com``.

Supports legacy ``.xls`` (xlrd) and ``.xlsx`` (openpyxl). Column headers are matched
flexibly (synonyms, case-insensitive).
"""
from __future__ import annotations

import csv
import io
import re
import tempfile
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

import xlrd
from openpyxl import load_workbook

# --- header synonyms → internal keys (used by ``upsert_reservation_from_record``) ---

HEADER_GROUPS: list[tuple[str, tuple[str, ...]]] = [
    (
        "reservation_id",
        (
            "id",
            "book number",
            "booking number",
            "booking no",
            "reservation number",
            "reservation no",
            "confirmation no",
            "book ref",
            "reference",
            "reservation id",
            "booking id",
        ),
    ),
    ("guest_name", ("guest name", "primary guest", "lead guest", "customer name", "guest")),
    ("guest_email", ("guest email", "contact email", "e-mail", "email", "email address")),
    (
        "guest_phone",
        ("guest phone", "phone number", "contact number", "telephone", "mobile phone", "mobile", "phone"),
    ),
    ("checkin", ("check-in", "check in", "arrival", "arrival date", "start date")),
    ("checkout", ("check-out", "check out", "departure", "departure date", "end date")),
    (
        "room_name",
        (
            "room name",
            "room type",
            "unit type",
            "accommodation",
            "unit name",
            "space",
            "listing title",
        ),
    ),
    ("reservation_status", ("reservation status", "booking status", "status")),
    # Avoid bare "price" — exports often label nightly rate as "Price" before a "Total" column.
    ("total_price_amount", ("total", "total price", "grand total", "total amount", "payment amount")),
    ("total_price_currency", ("currency", "curr")),
    ("meal_plan", ("meal plan", "meal", "board", "breakfast")),
    ("property_name", ("property name", "property", "hotel name", "listing")),
    ("book_date", ("book date", "booking date", "booked on", "reservation date")),
    ("adults", ("adults", "number of adults")),
    ("children", ("children", "number of children", "kids")),
    ("guest_country", ("booker country", "guest country", "country", "nationality")),
    ("guest_address", ("address", "street address", "guest address")),
    ("booked_by", ("booked by", "booker name")),
    ("rooms_count", ("rooms",)),
    ("persons", ("persons", "pax", "guests")),
    ("children_ages", ("children's age", "children age", "children ages")),
    ("commission_percent", ("commission %", "commission percent")),
    ("commission_amount", ("commission amount",)),
    ("payment_status_text", ("payment status",)),
    ("payment_method", ("payment method", "payment provider")),
    ("remarks", ("remarks",)),
    ("travel_purpose", ("travel purpose", "purpose of travel")),
    ("device", ("device",)),
    ("duration_nights", ("duration (nights)", "duration", "nights")),
    ("cancellation_date", ("cancellation date", "cancelled on", "canceled on")),
]


def _norm_header(s: Any) -> str:
    if s is None:
        return ""
    t = str(s).strip().lower()
    t = re.sub(r"\s+", " ", t)
    return t


def _match_field(norm_header: str) -> str | None:
    """Return internal field name if this column maps to our record schema."""
    if not norm_header:
        return None
    for key, synonyms in HEADER_GROUPS:
        for syn in synonyms:
            if syn == norm_header:
                return key
            if len(syn) >= 4 and syn in norm_header:
                return key
            if len(syn) >= 4 and norm_header in syn:
                # Avoid "address" matching guest_email via substring "email address"
                if key == "guest_email" and "email" not in norm_header and "mail" not in norm_header:
                    continue
                return key
    return None


def _score_total_price_header(nh: str) -> int:
    """Prefer stay total / balance columns over nightly \"Price\" or commission."""
    if not nh:
        return 0
    if "commission" in nh and "total" not in nh:
        return 0
    if "grand" in nh and "total" in nh:
        return 100
    if nh in ("total", "total amount", "total price", "amount due", "balance due", "balance"):
        return 95
    if nh.startswith("total ") or nh.endswith(" total"):
        return 88
    if "total" in nh and ("amount" in nh or "price" in nh or "payment" in nh):
        return 82
    if nh == "payment amount":
        return 78
    if nh in ("price", "room price", "rate", "adr", "average daily rate"):
        return 12
    if "price" in nh and "total" not in nh:
        return 15
    return 0


def _pick_total_price_column_index(norm_headers: list[str], preliminary: dict[str, int]) -> int | None:
    """Choose the best column for stay total; fallback to preliminary mapping or bare \"price\"."""
    best_i: int | None = None
    best_s = -1
    for i, nh in enumerate(norm_headers):
        s = _score_total_price_header(nh)
        if s > best_s:
            best_s = s
            best_i = i
    if best_i is not None and best_s >= 40:
        return best_i
    pre = preliminary.get("total_price_amount")
    if pre is not None:
        return pre
    for i, nh in enumerate(norm_headers):
        if nh == "price":
            return i
    return best_i


def _first_match_field(norm_headers: list[str]) -> dict[str, int]:
    """Map internal field name → column index (first winning column per field)."""
    out: dict[str, int] = {}
    for i, nh in enumerate(norm_headers):
        key = _match_field(nh)
        if key and key not in out:
            out[key] = i
    total_idx = _pick_total_price_column_index(norm_headers, out)
    if total_idx is not None:
        out["total_price_amount"] = total_idx
    return out


def _coerce_date_string(val: Any) -> str:
    """Return ISO date string for ``upsert_reservation_from_record`` / ``_parse_date``."""
    if isinstance(val, datetime):
        return val.date().isoformat()
    if isinstance(val, date):
        return val.isoformat()
    if val is None:
        return ""
    s = str(val).strip()
    if not s:
        return ""
    if " " in s:
        s = s.split()[0]
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%m/%d/%y", "%d/%m/%y"):
        try:
            return datetime.strptime(s[:10], fmt).date().isoformat()
        except ValueError:
            continue
    return s[:40]


def _stringify_id(val: Any) -> str:
    """Booking numbers from Excel are often floats (e.g. 4463239415.0)."""
    if val is None:
        return ""
    if isinstance(val, float) and val == int(val):
        return str(int(val))
    return str(val).strip()


def _parse_decimal(val: Any) -> Decimal | None:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float, Decimal)):
        try:
            return Decimal(str(val)).quantize(Decimal("0.01"))
        except InvalidOperation:
            return None
    s = str(val).strip().replace(",", "")
    m = re.search(r"-?[\d.]+", s)
    if not m:
        return None
    try:
        return Decimal(m.group(0)).quantize(Decimal("0.01"))
    except InvalidOperation:
        return None


def _parse_bool_paid(val: Any) -> bool | None:
    if val is None or val == "":
        return None
    s = str(val).strip().lower()
    if s in ("yes", "true", "1", "paid", "y"):
        return True
    if s in ("no", "false", "0", "n"):
        return False
    return None


def _xlrd_cell_date(book: xlrd.Book, sheet: Any, rowx: int, colx: int) -> date | Any:
    t = sheet.cell_type(rowx, colx)
    v = sheet.cell_value(rowx, colx)
    if t == xlrd.XL_CELL_DATE:
        try:
            tup = xlrd.xldate_as_tuple(v, book.datemode)
            return date(tup[0], tup[1], tup[2])
        except Exception:
            return v
    return v


def _read_xls(path: Path) -> tuple[list[str], list[list[Any]]]:
    book = xlrd.open_workbook(str(path))
    sheet = book.sheet_by_index(0)
    headers: list[str] = []
    for c in range(sheet.ncols):
        headers.append(str(_xlrd_cell_date(book, sheet, 0, c)))
    rows: list[list[Any]] = []
    for r in range(1, sheet.nrows):
        row: list[Any] = []
        for c in range(sheet.ncols):
            row.append(_xlrd_cell_date(book, sheet, r, c))
        rows.append(row)
    return headers, rows


def _read_xlsx(path: Path) -> tuple[list[str], list[list[Any]]]:
    wb = load_workbook(str(path), read_only=True, data_only=True)
    try:
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        first = next(rows_iter, None)
        if not first:
            return [], []
        headers = [("" if c is None else str(c)).strip() for c in first]
        rows: list[list[Any]] = []
        for tup in rows_iter:
            if tup is None:
                continue
            row = list(tup)
            if all(x is None or str(x).strip() == "" for x in row):
                continue
            rows.append(row)
        return headers, rows
    finally:
        wb.close()


def read_sheet(path: str | Path) -> tuple[list[str], list[list[Any]]]:
    p = Path(path)
    if not p.is_file():
        raise FileNotFoundError(str(p))
    suf = p.suffix.lower()
    if suf == ".xls":
        return _read_xls(p)
    if suf in (".xlsx", ".xlsm"):
        return _read_xlsx(p)
    raise ValueError(f"Unsupported extension {suf!r}; use .xls or .xlsx")


def _read_csv_raw(raw: bytes) -> tuple[list[str], list[list[Any]]]:
    """Parse UTF-8 (with BOM) CSV bytes into header row + data rows."""
    if not raw or not raw.strip():
        return [], []
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return [], []
    headers = [("" if c is None else str(c)).strip() for c in rows[0]]
    data_rows: list[list[Any]] = []
    for r in rows[1:]:
        if not r or all(str(c or "").strip() == "" for c in r):
            continue
        data_rows.append(list(r))
    return headers, data_rows


def _rows_to_records(headers: list[str], rows: list[list[Any]]) -> tuple[list[dict[str, Any]], list[str]]:
    """
    Parse header + grid rows into list of dicts suitable for ``upsert_reservation_from_record``.
    """
    norm_headers = [_norm_header(h) for h in headers]
    field_to_col = _first_match_field(norm_headers)
    records: list[dict[str, Any]] = []
    warnings: list[str] = []

    rid_col = field_to_col.get("reservation_id")
    if rid_col is None:
        for i, nh in enumerate(norm_headers):
            if ("booking" in nh and "number" in nh) or nh == "reference":
                rid_col = i
                break

    for ridx, row in enumerate(rows, start=2):
        if rid_col is not None and rid_col < len(row):
            rid = row[rid_col]
        else:
            rid = None
        if rid is None or _stringify_id(rid) == "":
            continue

        rec: dict[str, Any] = {}
        for field, col_idx in field_to_col.items():
            if col_idx >= len(row):
                continue
            val = row[col_idx]
            if field in ("checkin", "checkout", "book_date", "cancellation_date"):
                rec[field] = _coerce_date_string(val)
            elif field == "total_price_amount":
                d = _parse_decimal(val)
                if d is not None:
                    rec[field] = str(d)
            elif field == "commission_amount":
                s = str(val or "").strip().replace(" USD", "").replace(" EUR", "").replace(",", "")
                rec[field] = s
            elif field == "reservation_status":
                rec[field] = str(val).strip() if val is not None else ""
            else:
                rec[field] = str(val).strip() if val is not None else ""

        rec["reservation_id"] = _stringify_id(rid)
        rec["booking_number"] = rec["reservation_id"]

        paid_col = None
        for i, nh in enumerate(norm_headers):
            if nh == "payment status" or ("payment" in nh and "status" in nh):
                paid_col = i
                break
        if paid_col is not None and paid_col < len(row):
            b = _parse_bool_paid(row[paid_col])
            if b is not None:
                rec["is_paid_online"] = b
        pst = (rec.get("payment_status_text") or "").strip().lower()
        if pst and "paid" in pst and "not" not in pst:
            rec["is_paid_online"] = True
        elif pst and ("unpaid" in pst or "not paid" in pst or "pending" in pst):
            rec["is_paid_online"] = False

        if not rec.get("checkin") or not rec.get("checkout"):
            warnings.append(f"Row {ridx}: skipped (missing check-in/out): booking {rec.get('reservation_id', '?')}")
            continue
        if not rec.get("room_name"):
            for i, nh in enumerate(norm_headers):
                if "room" in nh or "unit" in nh:
                    if i < len(row) and row[i] is not None:
                        v = str(row[i]).strip()
                        if v.replace(".", "").isdigit():
                            continue
                        rec["room_name"] = v
                        break

        records.append(rec)

    return records, warnings


def sheet_to_records(path: str | Path) -> tuple[list[dict[str, Any]], list[str]]:
    """
    Parse spreadsheet into list of dicts suitable for ``upsert_reservation_from_record``
    (same keys as JSON scraper rows where possible).
    """
    headers, rows = read_sheet(path)
    return _rows_to_records(headers, rows)


def parse_booking_spreadsheet_upload(filename: str, raw: bytes) -> tuple[list[dict[str, Any]], list[str]]:
    """
    Parse an uploaded Booking.com-style export from raw bytes (``.xls``, ``.xlsx``, ``.csv``).

    ``filename`` is used only for extension detection; callers should validate size/type first.
    """
    if not raw:
        raise ValueError("Empty file.")
    ext = Path(filename or "").suffix.lower()
    if ext == ".csv":
        headers, rows = _read_csv_raw(raw)
        if not headers:
            raise ValueError("CSV has no header row.")
        return _rows_to_records(headers, rows)
    if ext not in (".xls", ".xlsx", ".xlsm"):
        ext = ".xls"
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
        tf.write(raw)
        tmp = Path(tf.name)
    try:
        headers, rows = read_sheet(tmp)
        return _rows_to_records(headers, rows)
    finally:
        tmp.unlink(missing_ok=True)


def summarize_headers(path: str | Path) -> str:
    headers, rows = read_sheet(path)
    norm = [_norm_header(h) for h in headers]
    field_to_col = _first_match_field(norm)
    lines = [f"File: {path}", f"Columns ({len(headers)}): {headers}", "", "Auto-mapped fields:"]
    for k, v in sorted(field_to_col.items()):
        lines.append(f"  {k} ← column {v} ({headers[v]!r})")
    lines.append(f"\nData rows (non-header): {len(rows)}")
    if rows:
        lines.append(f"First row sample: {rows[0][: min(8, len(rows[0]))]}...")
    return "\n".join(lines)
