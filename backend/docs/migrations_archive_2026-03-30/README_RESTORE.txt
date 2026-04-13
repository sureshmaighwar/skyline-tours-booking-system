Migrations reset (2026-04-07)
=============================

Previous numbered migration files (0001, 0002, …) under apps/*/migrations/ were removed and
replaced with fresh 0001_initial migrations generated from the current models (FinalDB-aligned).

If you need the OLD migration files back:
  - Restore from Git:  git checkout <commit-before-reset> -- apps/*/migrations/*.py
  - Or use your own backup copy if you saved one before this reset.

After pulling this branch on a machine with an EXISTING database that already applied the old
migrations, do NOT run migrate blindly. Prefer one of:
  - New / empty database: load schema from docs/Database/FinalDB.sql (optional), then
    python manage.py migrate
  - Or reset django_migrations and data in coordination with your DBA (advanced).

Fresh environment:
  python manage.py migrate

Also fixed in this work:
  - door_locks: LockStatus / AccessMethod TextChoices; cardlock_room_sync uses last_accessed
    (FinalDB has no last_sync/updated_at on door_lock).
  - bookings/admin: RoomPlatform cannot be registered in Django admin (composite PK).
  - payments: index name shortened to satisfy Django’s 30-character limit for index names.
  - maintenance/rooms admin: removed invalid readonly_fields / filter_horizontal.

Helper scripts (backend/tools/):
  - run_makemigrations.py — run after model changes
  - archive_and_clear_migrations.py — optional local backup-then-delete workflow
