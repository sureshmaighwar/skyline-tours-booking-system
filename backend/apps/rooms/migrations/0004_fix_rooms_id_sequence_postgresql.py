# Fix PostgreSQL sequence for public.rooms.id after manual imports or restores
# that left the sequence behind max(id) — prevents IntegrityError on INSERT.

from django.db import connection, migrations


def fix_rooms_sequence(apps, schema_editor):
    if connection.vendor != "postgresql":
        return
    with connection.cursor() as cursor:
        cursor.execute("SELECT COALESCE(MAX(id), 0) FROM rooms")
        max_id = cursor.fetchone()[0]
        cursor.execute("SELECT pg_get_serial_sequence('rooms', 'id')")
        row = cursor.fetchone()
        seq_name = row[0] if row else None
        if not seq_name:
            return
        if max_id == 0:
            cursor.execute("SELECT setval(%s, 1, false)", [seq_name])
        else:
            cursor.execute("SELECT setval(%s, %s, true)", [seq_name, max_id])


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("rooms", "0003_add_room_featured_index"),
    ]

    operations = [
        migrations.RunPython(fix_rooms_sequence, noop_reverse),
    ]
