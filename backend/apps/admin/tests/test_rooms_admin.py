"""Admin room inventory API tests."""
import io

import pytest
from decimal import Decimal
from django.db import utils as db_utils
from rest_framework import status

from apps.bookings.factories import ReservationFactory
from apps.rooms.models import Amenity, Building, Room, RoomType
from apps.rooms.serializers import room_platform_amenity_catalog
from apps.rooms.factories import RoomFactory, RoomTypeFactory
from apps.rooms.inventory_import import (
    DEFAULT_INVENTORY,
    _parse_row_to_catalog_entry,
    catalog_summary_from_catalog,
    commit_inventory_import,
    parse_rate_spreadsheet_with_meta,
    preview_inventory_import,
)


def _make_rate_workbook():
    try:
        import openpyxl
    except ImportError:
        pytest.skip("openpyxl not installed")
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Room Rates"
    ws.append(["Qty", "Room / Unit Type", "Rate USD"])
    ws.append([1, "Single room with private bathroom", 25])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def _make_rate_workbook_label_first():
    try:
        import openpyxl
    except ImportError:
        pytest.skip("openpyxl not installed")
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Room Rates"
    ws.append(["Room / Unit Type", "Qty", "Rate USD"])
    ws.append(["Twin room with private bathroom", 2, 30])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


class _UploadStub:
    def __init__(self, name: str, data: bytes):
        self.name = name
        self._data = data

    def read(self):
        return self._data

    def seek(self, pos):
        pass


@pytest.mark.django_db
class TestAdminRoomsAPI:
    def test_list_requires_auth(self, api_client):
        resp = api_client.get("/api/admin/rooms/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_filters_by_is_available(self, admin_client):
        RoomFactory(room_number="AV1", is_available=True)
        RoomFactory(room_number="HID1", is_available=False)
        resp = admin_client.get("/api/admin/rooms/", {"is_available": "true"})
        assert resp.status_code == status.HTTP_200_OK
        body = resp.json()
        data = body.get("data") or body
        results = data.get("results", data) if isinstance(data, dict) else data
        numbers = {r["room_number"] for r in results}
        assert "AV1" in numbers
        assert "HID1" not in numbers

    def test_bulk_set_price(self, admin_client):
        room = RoomFactory(websites_price_per_night=50)
        resp = admin_client.post(
            "/api/admin/rooms/bulk-update/",
            {"room_ids": [room.pk], "action": "set_price", "price": "75.00"},
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK
        room.refresh_from_db()
        assert str(room.websites_price_per_night) in ("75.00", "75.0", "75")

    def test_import_preview_with_xlsx(self, admin_client):
        buf = _make_rate_workbook()
        resp = admin_client.post(
            "/api/admin/rooms/import/preview/",
            {
                "file": ("rates.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                "deactivate_non_catalog": "true",
            },
            format="multipart",
        )
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json().get("data") or resp.json()
        assert data.get("total_planned", 0) >= 1
        assert "non_catalog_deactivated" in data
        assert data.get("parse_source") == "spreadsheet"
        assert len(data.get("catalog_summary") or []) >= 1
        assert len(data.get("sample_rows") or []) >= 1

    def test_import_commit_creates_default_building_with_valid_area(self):
        Building.objects.filter(building_number="MAIN").delete()
        catalog = [(DEFAULT_INVENTORY[0][0], 1, Decimal("25"), "Single", "S", 1, Decimal("25.0"), 1)]
        result = commit_inventory_import(catalog=catalog, skip_existing=False, deactivate_non_catalog=False)
        assert result["created"] >= 1
        building = Building.objects.get(building_number="MAIN")
        assert building.area >= 1

    def test_parse_rate_spreadsheet_label_qty_price_column_order(self):
        buf = _make_rate_workbook_label_first()
        parsed = parse_rate_spreadsheet_with_meta(_UploadStub("rates.xlsx", buf.read()))
        assert parsed["parse_source"] == "spreadsheet"
        assert len(parsed["catalog"]) == 1
        assert parsed["catalog"][0][3] == "Twin"

        entry_qty_first = _parse_row_to_catalog_entry(
            (2, "Double room with private bathroom", 30), 0, 1, 2
        )
        entry_label_first = _parse_row_to_catalog_entry(
            ("Double room with private bathroom", 2, 30), 1, 0, 2
        )
        assert entry_qty_first is not None
        assert entry_label_first is not None
        assert entry_qty_first[3] == "Double"
        assert entry_label_first[3] == "Double"

    def test_preview_catalog_summary_has_eight_types(self):
        summary = catalog_summary_from_catalog(DEFAULT_INVENTORY)
        assert len(summary) == 8
        prefixes = {item["prefix"] for item in summary}
        assert len(prefixes) == 8
        preview = preview_inventory_import(catalog=DEFAULT_INVENTORY, parse_source="default_fallback")
        assert preview["total_planned"] == 71
        assert len(preview["catalog_summary"]) == 8
        prefixes_in_sample = {row.get("number_prefix") for row in preview["sample_rows"]}
        assert len(prefixes_in_sample) == 8
        assert {"S01", "TW01", "D01", "DS01", "TS01", "2BR01", "3BR01", "5BR01"}.issubset(
            {row["room_number"] for row in preview["sample_rows"]}
        )

    def test_import_commit_deactivates_non_catalog_rooms(self, admin_client):
        RoomFactory(room_number="5041", is_available=True)
        RoomFactory(room_number="S01", is_available=True)
        buf = _make_rate_workbook()
        preview = admin_client.post(
            "/api/admin/rooms/import/preview/",
            {
                "file": ("rates.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                "skip_existing": "false",
                "deactivate_non_catalog": "true",
                "deactivate_legacy": "false",
            },
            format="multipart",
        )
        assert preview.status_code == status.HTTP_200_OK
        token = (preview.json().get("data") or preview.json()).get("import_token")
        commit = admin_client.post("/api/admin/rooms/import/commit/", {"import_token": token}, format="json")
        assert commit.status_code == status.HTTP_200_OK
        assert Room.objects.get(room_number="5041").is_available is False
        assert Room.objects.get(room_number="S01").is_available is True

    def test_inventory_import_update_existing(self):
        rt = RoomTypeFactory(type="Single")
        room = RoomFactory(room_number="S01", room_type=rt, websites_price_per_night=Decimal("10"), is_available=True)
        catalog = [(DEFAULT_INVENTORY[0][0], 1, Decimal("25"), "Single", "S", 1, Decimal("25.0"), 1)]
        result = commit_inventory_import(catalog=catalog, skip_existing=False, deactivate_non_catalog=False)
        room.refresh_from_db()
        assert result["updated"] >= 1
        assert room.websites_price_per_night == Decimal("25")

    def test_preview_non_catalog_count(self):
        RoomFactory(room_number="6036", is_available=True)
        RoomFactory(room_number="611", is_available=True)
        preview = preview_inventory_import(catalog=DEFAULT_INVENTORY, deactivate_non_catalog=True)
        assert preview["non_catalog_deactivated"] >= 2

    def test_replace_inventory_normalizes_options(self):
        from apps.rooms.inventory_import import normalize_import_options

        opts = normalize_import_options({"replace_inventory": True, "skip_existing": True})
        assert opts["skip_existing"] is False
        assert opts["deactivate_non_catalog"] is True
        assert opts["with_platform_prices"] is True

    def test_merge_import_commit_options_uses_request_replace_on_cache_miss(self):
        from apps.rooms.inventory_import import merge_import_commit_options

        opts = merge_import_commit_options(
            {"skip_existing": True, "deactivate_non_catalog": False},
            {"replace_inventory": True},
        )
        assert opts["deactivate_non_catalog"] is True
        assert opts["skip_existing"] is False

    def test_import_commit_unlists_when_replace_sent_without_cache(self, admin_client):
        from django.core.cache import cache

        RoomFactory(room_number="5041", is_available=True)
        RoomFactory(room_number="S01", is_available=True)
        buf = _make_rate_workbook()
        preview = admin_client.post(
            "/api/admin/rooms/import/preview/",
            {
                "file": ("rates.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                "replace_inventory": "true",
            },
            format="multipart",
        )
        assert preview.status_code == status.HTTP_200_OK
        token = (preview.json().get("data") or preview.json()).get("import_token")
        cache.delete(f"admin_room_import:{token}")
        buf2 = _make_rate_workbook()
        commit = admin_client.post(
            "/api/admin/rooms/import/commit/",
            {
                "import_token": token,
                "replace_inventory": "true",
                "file": ("rates.xlsx", buf2, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            },
            format="multipart",
        )
        assert commit.status_code == status.HTTP_200_OK
        body = commit.json().get("data") or commit.json()
        assert body.get("non_catalog_deactivated", 0) >= 1
        assert Room.objects.get(room_number="5041").is_available is False
        assert Room.objects.get(room_number="S01").is_available is True

    def test_import_commit_uses_filesystem_preview_when_cache_cleared(self, admin_client):
        from django.core.cache import cache

        from apps.admin.views import _delete_room_import_preview

        RoomFactory(room_number="5041", is_available=True)
        buf = _make_rate_workbook()
        preview = admin_client.post(
            "/api/admin/rooms/import/preview/",
            {
                "file": ("rates.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                "replace_inventory": "true",
            },
            format="multipart",
        )
        assert preview.status_code == status.HTTP_200_OK
        token = (preview.json().get("data") or preview.json()).get("import_token")
        cache.delete(f"admin_room_import:{token}")
        commit = admin_client.post(
            "/api/admin/rooms/import/commit/",
            {"import_token": token, "replace_inventory": "true"},
            format="multipart",
        )
        assert commit.status_code == status.HTTP_200_OK
        assert Room.objects.get(room_number="5041").is_available is False
        _delete_room_import_preview(token)

    def test_upsert_room_types_from_catalog(self):
        from apps.rooms.inventory_import import upsert_room_types_from_catalog

        catalog = [(DEFAULT_INVENTORY[0][0], 1, Decimal("99"), "Single", "S", 1, Decimal("25.0"), 1)]
        n = upsert_room_types_from_catalog(catalog)
        assert n >= 1
        rt = RoomType.objects.get(type="Single")
        assert rt.default_price_usd == Decimal("99")

    def test_bulk_delete_blocked_with_active_reservation(self, admin_client):
        room = RoomFactory()
        ReservationFactory(room=room, canceled=False)
        resp = admin_client.post(
            "/api/admin/rooms/bulk-delete/",
            {"room_ids": [room.pk], "hard_delete": True},
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json().get("data") or resp.json()
        assert room.pk in data.get("blocked", [])
        assert Room.objects.filter(pk=room.pk).exists()

    def test_list_includes_reservation_flags(self, admin_client):
        room = RoomFactory(room_number="FLAG1")
        ReservationFactory(room=room, canceled=True)
        resp = admin_client.get("/api/admin/rooms/", {"search": "FLAG1"})
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json().get("data") or resp.json()
        results = data.get("results", data) if isinstance(data, dict) else data
        row = next(r for r in results if r["room_number"] == "FLAG1")
        assert row["has_any_reservations"] is True
        assert row["has_active_reservations"] is False

    def test_delete_blocked_when_reservation_exists(self, admin_client):
        room = RoomFactory(room_number="DEL1")
        ReservationFactory(room=room, canceled=False)
        resp = admin_client.delete(f"/api/admin/rooms/{room.pk}/")
        assert resp.status_code == status.HTTP_409_CONFLICT
        msg = resp.json().get("message", "")
        assert "bookings" in msg.lower() or "reservations" in msg.lower()
        assert Room.objects.filter(pk=room.pk).exists()

    def test_delete_room_succeeds_without_reservations(self, admin_client):
        room = RoomFactory(room_number="DEL-OK")
        resp = admin_client.delete(f"/api/admin/rooms/{room.pk}/")
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json().get("success") is True
        assert not Room.objects.filter(pk=room.pk).exists()

    def test_delete_returns_friendly_message_when_maintenance_table_missing(self, admin_client, monkeypatch):
        from apps.rooms.models import Room

        room = RoomFactory(room_number="DEL-MNT")

        def _missing_maintenance_table_delete(self, using=None, keep_parents=False):
            raise db_utils.ProgrammingError('relation "maintenance_schedule" does not exist')

        monkeypatch.setattr(Room, "delete", _missing_maintenance_table_delete)
        resp = admin_client.delete(f"/api/admin/rooms/{room.pk}/")
        assert resp.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
        msg = resp.json().get("message", "")
        assert "maintenance" in msg.lower()
        assert "migrate maintenance" in msg.lower()
        assert Room.objects.filter(pk=room.pk).exists()


@pytest.mark.django_db
class TestAdminRoomTypesAPI:
    def test_create_and_delete_guard(self, admin_client):
        rt = RoomTypeFactory(type="Single")
        room = RoomFactory(room_type=rt)
        resp = admin_client.delete(f"/api/admin/room-types/{rt.pk}/")
        assert resp.status_code in (status.HTTP_400_BAD_REQUEST, status.HTTP_409_CONFLICT)
        body = resp.json()
        data = body.get("data") or body
        assert data.get("room_count", 0) >= 1
        assert data.get("listed_room_count") is not None
        assert room.room_type_id == rt.pk

    def test_apply_price_requires_default_price(self, admin_client):
        rt = RoomTypeFactory(type="Deluxe", default_price_usd=None)
        resp = admin_client.post(f"/api/admin/room-types/{rt.pk}/apply-price-to-rooms/", {}, format="json")
        assert resp.status_code == status.HTTP_400_BAD_REQUEST
        assert "default price" in (resp.json().get("message") or "").lower()

    def test_apply_price_with_body_price(self, admin_client):
        rt = RoomTypeFactory(type="Premium", default_price_usd=None)
        room = RoomFactory(room_type=rt, websites_price_per_night=Decimal("10"))
        resp = admin_client.post(
            f"/api/admin/room-types/{rt.pk}/apply-price-to-rooms/",
            {"price": "55.00"},
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK
        room.refresh_from_db()
        rt.refresh_from_db()
        assert rt.default_price_usd == Decimal("55.00")
        assert room.websites_price_per_night == Decimal("55.00")

    def test_room_type_list_includes_listed_room_count(self, admin_client):
        rt = RoomTypeFactory(type="Single")
        RoomFactory(room_type=rt, is_available=True)
        RoomFactory(room_type=rt, is_available=False)
        resp = admin_client.get("/api/admin/room-types/")
        assert resp.status_code == status.HTTP_200_OK
        body = resp.json().get("data") or resp.json()
        results = body.get("results", body) if isinstance(body, dict) else body
        row = next(r for r in results if r["id"] == rt.pk)
        assert row["room_count"] == 2
        assert row["listed_room_count"] == 1


@pytest.mark.django_db
class TestImportRoomTypeReconciliation:
    def test_replace_import_detaches_type_from_non_catalog_rooms(self):
        double_type = RoomTypeFactory(type="Double")
        RoomTypeFactory(type="Deluxe")
        orphan = RoomFactory(room_number="5041", room_type=double_type, is_available=True)
        catalog = [(DEFAULT_INVENTORY[2][0], 15, Decimal("30"), "Double", "D", 2, Decimal("35.0"), 2)]
        result = commit_inventory_import(catalog=catalog, replace_inventory=True)
        orphan.refresh_from_db()
        assert orphan.room_type_id is None
        assert orphan.is_available is False
        assert result["types_detached"] >= 1
        assert Room.objects.filter(room_type=double_type, is_available=True).count() == 15
        assert "Deluxe" in result.get("orphan_types_removed", [])

    def test_detach_skipped_without_deactivate_non_catalog(self):
        double_type = RoomTypeFactory(type="Double")
        orphan = RoomFactory(room_number="5041", room_type=double_type, is_available=True)
        catalog = [(DEFAULT_INVENTORY[2][0], 1, Decimal("30"), "Double", "D", 2, Decimal("35.0"), 2)]
        commit_inventory_import(
            catalog=catalog,
            skip_existing=False,
            deactivate_non_catalog=False,
            replace_inventory=False,
        )
        orphan.refresh_from_db()
        assert orphan.room_type_id == double_type.pk


@pytest.mark.django_db
class TestAdminAmenitiesAPI:
    def test_public_amenity_list_from_db(self, api_client):
        resp = api_client.get("/api/rooms/amenities/")
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json().get("data") or resp.json()
        assert isinstance(data, list)
        assert len(data) >= 1
        assert "id" in data[0] and "name" in data[0]

    def test_create_amenity(self, admin_client):
        resp = admin_client.post(
            "/api/admin/amenities/",
            {
                "name": "Rooftop access",
                "code": "rooftop_access",
                "description": "Test",
                "sort_order": 99,
                "is_active": True,
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_201_CREATED
        body = resp.json().get("data") or resp.json()
        assert body.get("code") == "rooftop_access"
        assert Amenity.objects.filter(code="rooftop_access").exists()

    def test_catalog_helper_reads_db(self):
        catalog = room_platform_amenity_catalog()
        assert len(catalog) >= 1
        wifi = next((r for r in catalog if r.get("code") == "wifi"), None)
        assert wifi is not None
