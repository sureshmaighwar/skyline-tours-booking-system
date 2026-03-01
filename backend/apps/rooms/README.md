# Rooms app

Room catalog: room types, amenities, and rooms with availability by date range.

---

## Models

| Model | Description |
|-------|-------------|
| **RoomType** | `code`, `name`, `description` (e.g. single, double, twin, suite). |
| **Amenity** | `code`, `name`, `icon` (e.g. WiFi, AC). |
| **Room** | `uuid`, `room_number`, `room_type` (FK), `bed_type`, `room_size_sqft`, `price_per_night`, `description`, `images` (JSONField), `amenities` (M2M), `status` (RoomStatus), `floor_number`, `max_occupancy`, timestamps. |

**RoomStatus:** available, booked, maintenance.

**Method:** `Room.is_available_for(check_in, check_out)` — returns True if status is available and no overlapping non-cancelled bookings.

---

## API (prefix: `/api/rooms/`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `types/` | List room types |
| GET | `types/<id>/` | Retrieve room type |
| GET | `amenities/` | List amenities |
| GET | `amenities/<id>/` | Retrieve amenity |
| GET | `availability-check/` | Check availability (query: room and/or dates) |
| GET | `` | List rooms (filter, search, order; query: `check_in_date`, `check_out_date`, etc.) |
| GET | `<uuid>/` | Retrieve room by UUID |

---

## Key files

- **views.py** — RoomViewSet (list, retrieve, availability_check), RoomTypeViewSet, AmenityViewSet.
- **serializers.py** — Nested serializers for room with type and amenities.
- **filters.py** — RoomFilter (django-filter): status, room type, date range, etc.

Lookup: rooms use `uuid` in URLs; list can be filtered by availability dates and booking status.
