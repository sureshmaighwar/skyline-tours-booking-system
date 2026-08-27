"""Managed amenity catalog — idempotent DDL (PostgreSQL partial-rerun safe)."""
from django.db import migrations, models


SEED_FLAGS = (
    ("wifi", "WiFi"),
    ("air_conditioning", "Air conditioning"),
    ("heating", "Heating"),
    ("parking", "Parking"),
    ("tv", "TV"),
    ("mini_bar", "Mini bar"),
    ("safe", "Safe"),
    ("balcony", "Balcony"),
    ("hair_dryer", "Hair dryer"),
    ("kitchen", "Kitchen"),
)


def _column_exists(cursor, table: str, column: str, vendor: str) -> bool:
    if vendor == "postgresql":
        cursor.execute(
            """
            SELECT 1 FROM information_schema.columns
            WHERE table_name = %s AND column_name = %s
            """,
            [table, column],
        )
        return cursor.fetchone() is not None
    if vendor == "sqlite":
        cursor.execute(f'PRAGMA table_info("{table}")')
        return any(row[1] == column for row in cursor.fetchall())
    return False


def _apply_amenity_catalog_db(apps, schema_editor):
    """All DDL in one idempotent pass (safe after a failed 0007 attempt)."""
    connection = schema_editor.connection
    vendor = connection.vendor

    if vendor == "postgresql":
        table_stmts = [
            """
            CREATE TABLE IF NOT EXISTS amenity (
                id serial PRIMARY KEY,
                name varchar(100) NOT NULL,
                description text NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS room_amenity (
                id bigserial PRIMARY KEY,
                room_id bigint NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
                amenity_id integer NOT NULL REFERENCES amenity(id) ON DELETE CASCADE
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_room_amenity_room ON room_amenity (room_id)",
            "CREATE INDEX IF NOT EXISTS idx_room_amenity_amenity ON room_amenity (amenity_id)",
        ]
    elif vendor == "sqlite":
        table_stmts = [
            """
            CREATE TABLE IF NOT EXISTS amenity (
                id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                name varchar(100) NOT NULL,
                description text NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS room_amenity (
                id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                room_id bigint NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
                amenity_id integer NOT NULL REFERENCES amenity(id) ON DELETE CASCADE
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_room_amenity_room ON room_amenity (room_id)",
            "CREATE INDEX IF NOT EXISTS idx_room_amenity_amenity ON room_amenity (amenity_id)",
        ]
    else:
        return

    with connection.cursor() as cursor:
        for raw in table_stmts:
            cursor.execute(raw.strip())

        if vendor == "postgresql":
            col_defs = [
                ("code", "ALTER TABLE amenity ADD COLUMN IF NOT EXISTS code varchar(64)"),
                (
                    "platform_flag",
                    "ALTER TABLE amenity ADD COLUMN IF NOT EXISTS platform_flag varchar(64)",
                ),
                ("sort_order", "ALTER TABLE amenity ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0"),
                ("is_active", "ALTER TABLE amenity ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true"),
            ]
            for _col, stmt in col_defs:
                cursor.execute(stmt)

            # Remove SlugField pattern-op indexes left by a failed migration attempt.
            cursor.execute(
                """
                SELECT indexname FROM pg_indexes
                WHERE tablename = 'amenity' AND indexname LIKE '%code%' AND indexname LIKE '%like%'
                """
            )
            for (idx_name,) in cursor.fetchall():
                cursor.execute(f'DROP INDEX IF EXISTS "{idx_name}"')

            cursor.execute(
                "CREATE INDEX IF NOT EXISTS amenity_platform_flag_idx ON amenity (platform_flag)"
            )

        elif vendor == "sqlite":
            if not _column_exists(cursor, "amenity", "code", vendor):
                cursor.execute("ALTER TABLE amenity ADD COLUMN code varchar(64) NOT NULL DEFAULT 'legacy'")
            if not _column_exists(cursor, "amenity", "platform_flag", vendor):
                cursor.execute("ALTER TABLE amenity ADD COLUMN platform_flag varchar(64) NULL")
            if not _column_exists(cursor, "amenity", "sort_order", vendor):
                cursor.execute("ALTER TABLE amenity ADD COLUMN sort_order integer NOT NULL DEFAULT 0")
            if not _column_exists(cursor, "amenity", "is_active", vendor):
                cursor.execute("ALTER TABLE amenity ADD COLUMN is_active bool NOT NULL DEFAULT 1")
            cursor.execute(
                "CREATE INDEX IF NOT EXISTS amenity_platform_flag_idx ON amenity (platform_flag)"
            )


def _backfill_and_seed(apps, schema_editor):
    Amenity = apps.get_model("rooms", "Amenity")
    for row in Amenity.objects.all():
        if not row.code or row.code == "legacy":
            base = (row.name or "amenity").lower().replace(" ", "_")[:50]
            code = base or f"amenity_{row.pk}"
            n = 1
            while Amenity.objects.filter(code=code).exclude(pk=row.pk).exists():
                code = f"{base}_{n}"
                n += 1
            row.code = code
            row.save(update_fields=["code"])

    for i, (code, label) in enumerate(SEED_FLAGS, start=1):
        row = Amenity.objects.filter(code=code).first()
        if row:
            row.name = label
            row.platform_flag = code
            row.sort_order = i
            row.is_active = True
            row.save(update_fields=["name", "platform_flag", "sort_order", "is_active"])
            continue
        legacy = Amenity.objects.filter(pk=i).first()
        if legacy:
            legacy.name = label
            legacy.code = code
            legacy.platform_flag = code
            legacy.sort_order = i
            legacy.is_active = True
            legacy.save(update_fields=["name", "platform_flag", "sort_order", "is_active"])
            continue
        Amenity.objects.create(
            name=label,
            code=code,
            platform_flag=code,
            sort_order=i,
            is_active=True,
        )

    connection = schema_editor.connection
    vendor = connection.vendor
    with connection.cursor() as cursor:
        if vendor == "postgresql":
            cursor.execute(
                """
                SELECT indexname FROM pg_indexes
                WHERE tablename = 'amenity'
                  AND indexdef ILIKE '%UNIQUE%'
                  AND indexdef ILIKE '%(code)%'
                """
            )
            if cursor.fetchone() is None:
                cursor.execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS amenity_code_uniq ON amenity (code)"
                )
        elif vendor == "sqlite":
            cursor.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS amenity_code_uniq ON amenity (code)"
            )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0006_room_type_catalog_and_floors"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunPython(_apply_amenity_catalog_db, noop_reverse),
            ],
            state_operations=[
                migrations.AlterModelOptions(
                    name="amenity",
                    options={"managed": True, "ordering": ["sort_order", "name"]},
                ),
                migrations.AddField(
                    model_name="amenity",
                    name="code",
                    field=models.CharField(default="legacy", max_length=64),
                    preserve_default=False,
                ),
                migrations.AddField(
                    model_name="amenity",
                    name="platform_flag",
                    field=models.CharField(blank=True, db_index=True, max_length=64, null=True),
                ),
                migrations.AddField(
                    model_name="amenity",
                    name="sort_order",
                    field=models.IntegerField(default=0),
                ),
                migrations.AddField(
                    model_name="amenity",
                    name="is_active",
                    field=models.BooleanField(default=True),
                ),
                migrations.AlterField(
                    model_name="amenity",
                    name="code",
                    field=models.CharField(max_length=64, unique=True),
                ),
            ],
        ),
        migrations.RunPython(_backfill_and_seed, noop_reverse),
    ]
