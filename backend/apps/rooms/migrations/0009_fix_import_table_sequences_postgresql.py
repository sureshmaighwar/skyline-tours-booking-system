# After pg_restore, serial sequences for room_platforms, room_type, etc. can lag behind MAX(id),
# causing IntegrityError on INSERT during admin room import commit.

from django.db import connection, migrations


def fix_import_sequences(apps, schema_editor):
    if connection.vendor != "postgresql":
        return
    from apps.core.pg_sequences import fix_import_related_sequences

    fix_import_related_sequences()


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("rooms", "0008_alter_roomtype_options"),
    ]

    operations = [
        migrations.RunPython(fix_import_sequences, noop_reverse),
    ]
