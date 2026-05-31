"""Default building/floor catalog for inventory import and room validation."""
from __future__ import annotations

from apps.rooms.models import Building, Floor

DEFAULT_BUILDING_NUMBER = "MAIN"
DEFAULT_BUILDING_NAME = "Main Property"
DEFAULT_BUILDING_AREA = 1
DEFAULT_FLOOR_LABELS = {
    1: "Floor 1",
    2: "Floor 2",
    3: "Floor 3",
    4: "Floor 4",
    5: "Floor 5",
    6: "Floor 6",
}


def get_or_create_default_building() -> Building:
    building, created = Building.objects.get_or_create(
        building_number=DEFAULT_BUILDING_NUMBER,
        defaults={
            "building_name": DEFAULT_BUILDING_NAME,
            "area": DEFAULT_BUILDING_AREA,
            "address": "",
        },
    )
    if not created and (building.area or 0) <= 0:
        building.area = DEFAULT_BUILDING_AREA
        building.save(update_fields=["area"])
    return building


def ensure_floors_for_building(building: Building, floor_numbers: set[int] | None = None) -> None:
    floor_numbers = floor_numbers or set(DEFAULT_FLOOR_LABELS.keys())
    for num in sorted(floor_numbers):
        label = DEFAULT_FLOOR_LABELS.get(num, f"Floor {num}")
        Floor.objects.update_or_create(
            building=building,
            floor_number=num,
            defaults={"label": label, "is_active": True, "sort_order": num},
        )


def floor_exists(building_id: int | None, floor_number: int) -> bool:
    if building_id is None:
        return False
    return Floor.objects.filter(
        building_id=building_id,
        floor_number=floor_number,
        is_active=True,
    ).exists()
