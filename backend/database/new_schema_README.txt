Stayline — new_schema.sql (prompt_03)
=====================================

This file is a standalone SQL blueprint. For the Django + mobile app use instead:
  migrate + seed_data (see scripts/init_django_db.ps1 and docs/LOGIN_CREDENTIALS_AND_FLOW.txt).

Apply (empty public schema recommended):
  cd .../backend/database
  psql -U postgres -d skyline_new_system -v ON_ERROR_STOP=1 -f new_schema.sql

Verify:
  psql -U postgres -d skyline_new_system -v ON_ERROR_STOP=1 -f new_schema_verify.sql

Django migrate (existing codebase):
  cd .../skyline_booking/backend
  .\.venv\Scripts\activate
  python manage.py migrate

Note: new_schema.sql defines 14 domain tables + views/triggers using names/columns that
do NOT match the current Django models (FinalDB-style user_type, reservation, …). Treat
this file as a standalone blueprint unless you align models and migrations to it.

Expected seed row counts — see output of the COUNT(*) section in new_schema_verify.sql.
