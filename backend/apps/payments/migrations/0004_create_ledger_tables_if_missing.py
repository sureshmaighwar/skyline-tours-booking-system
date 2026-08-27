"""
Create physical tables for TransactionType, TransactionSource, TransactionLog.

0001_initial used SeparateDatabaseAndState with database_operations=[] (legacy
FinalDB alignment). Django state includes these models but no DDL ran, so SQLite
tests (and DBs without FinalDB.sql) had no ``transactions_log`` table — e.g.
``prefetch_related("transaction_logs")`` on reservations failed.

Idempotent: CREATE TABLE IF NOT EXISTS. PostgreSQL uses public.*; SQLite uses
vendor-specific DDL (no schema prefix).
"""
from django.db import migrations

# SQLite — column names match Django db_column / model field names.
SQLITE_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS transaction_types (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        type varchar(100) NOT NULL UNIQUE
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS transaction_sources (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        source varchar(100) NOT NULL UNIQUE
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS transactions_log (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        reservation_id bigint NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
        transaction_type_id bigint NOT NULL REFERENCES transaction_types(id) ON DELETE RESTRICT,
        transaction_source_id bigint NULL REFERENCES transaction_sources(id) ON DELETE SET NULL,
        amount decimal(10, 2) NOT NULL,
        payment_method varchar(50) NULL,
        payment_reference varchar(100) NULL,
        transaction_status varchar(20) NOT NULL DEFAULT 'completed',
        gateway_response text NULL,
        processed_by bigint NULL REFERENCES users(id) ON DELETE SET NULL,
        processed_at datetime NULL,
        notes text NULL,
        creation_date datetime NOT NULL,
        created_by varchar(100) NULL,
        updated_at datetime NOT NULL,
        updated_by varchar(100) NULL
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_transactions_log_reservation_id
    ON transactions_log (reservation_id)
    """,
]

# PostgreSQL — aligns with apps.payments.models (public.reservations, public.users).
PG_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS public.transaction_types (
        id BIGSERIAL PRIMARY KEY,
        type VARCHAR(100) NOT NULL UNIQUE
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS public.transaction_sources (
        id BIGSERIAL PRIMARY KEY,
        source VARCHAR(100) NOT NULL UNIQUE
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS public.transactions_log (
        id BIGSERIAL PRIMARY KEY,
        reservation_id BIGINT NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
        transaction_type_id BIGINT NOT NULL REFERENCES public.transaction_types(id) ON DELETE RESTRICT,
        transaction_source_id BIGINT NULL REFERENCES public.transaction_sources(id) ON DELETE SET NULL,
        amount NUMERIC(10, 2) NOT NULL,
        payment_method VARCHAR(50) NULL,
        payment_reference VARCHAR(100) NULL,
        transaction_status VARCHAR(20) NOT NULL DEFAULT 'completed',
        gateway_response JSONB NULL,
        processed_by BIGINT NULL REFERENCES public.users(id) ON DELETE SET NULL,
        processed_at TIMESTAMPTZ NULL,
        notes TEXT NULL,
        creation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by VARCHAR(100) NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by VARCHAR(100) NULL
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_transactions_log_reservation_id
    ON public.transactions_log (reservation_id)
    """,
]


def _apply(apps, schema_editor):
    conn = schema_editor.connection
    if conn.vendor == "sqlite":
        stmts = SQLITE_STATEMENTS
    elif conn.vendor == "postgresql":
        stmts = PG_STATEMENTS
    else:
        return
    for raw in stmts:
        stmt = raw.strip()
        if stmt:
            schema_editor.execute(stmt)


def _noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("payments", "0003_schema_db_column_alignment"),
        # Ensures ``reservations`` exists on SQLite (0004_1) before FK from transactions_log.
        ("bookings", "0004_1_create_booking_core_tables_if_missing"),
    ]

    operations = [
        migrations.RunPython(_apply, _noop_reverse),
    ]
