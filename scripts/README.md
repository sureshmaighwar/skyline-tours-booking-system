# Scripts — auto-sync setup

These scripts live in the **git repository root** (`skyline_booking/`). They help configure Booking.com JSON ingest and CardLock sync without overwriting `.env`.

| File | Purpose |
|------|--------|
| [auto_sync.env.snippet](auto_sync.env.snippet) | Commented variables to paste into `../.env` |
| [setup_auto_sync.bat](setup_auto_sync.bat) | Windows: install deps, migrate, print snippet, quick checks |
| [setup_auto_sync.sh](setup_auto_sync.sh) | Linux/macOS: same |
| [windows/run_booking_com_ingest.bat](windows/run_booking_com_ingest.bat) | One-shot `manage.py sync_booking_com` |
| [windows/run_cardlock_mdb_sync.bat](windows/run_cardlock_mdb_sync.bat) | One-shot `manage.py sync_cardlock_mdb` |
| [windows/create_scheduled_tasks.ps1](windows/create_scheduled_tasks.ps1) | Creates Windows Task Scheduler jobs (run as Administrator) |

Documentation: [docs/AUTO_SYNC_QUICKSTART.md](../docs/AUTO_SYNC_QUICKSTART.md), [docs/AUTO_SYNC_MONITORING.md](../docs/AUTO_SYNC_MONITORING.md).
