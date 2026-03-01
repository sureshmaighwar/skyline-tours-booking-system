# Maintenance app

Room maintenance scheduling: cleaning, repair, inspection, deep clean. Schedules are tied to a room and a user who created them.

---

## Models

| Model | Description |
|-------|-------------|
| **MaintenanceSchedule** | `uuid`, `room` (FK), `scheduled_by` (FK User, SET_NULL), `start_datetime`, `end_datetime`, `maintenance_type` (MaintenanceType), `status` (MaintenanceStatus), `notes` (blank), `created_at`, `updated_at`. |

**MaintenanceType:** cleaning, repair, inspection, deep_clean. **MaintenanceStatus:** scheduled, in_progress, completed, cancelled.

---

## API (prefix: `/api/maintenance/`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `` | List maintenance schedules |
| POST | `` | Create schedule (`scheduled_by` set from request user) |
| GET | `<uuid>/` | Retrieve by UUID |
| PUT | `<uuid>/` | Full update |
| PATCH | `<uuid>/` | Partial update |
| DELETE | `<uuid>/` | Delete schedule |
| POST | `<uuid>/start/` | Set status to in_progress |
| POST | `<uuid>/complete/` | Set status to completed |
| POST | `<uuid>/cancel/` | Set status to cancelled |

---

## Key files

- **views.py** — MaintenanceScheduleViewSet with custom actions: start, complete, cancel.
- **serializers.py** — MaintenanceScheduleSerializer (read with room_number, scheduled_by_email), MaintenanceScheduleCreateUpdateSerializer for write.

Lookup: schedules use `uuid` in URLs.
