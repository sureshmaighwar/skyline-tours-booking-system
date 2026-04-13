from django.db import migrations


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("admin", "0001_initial"),
        ("contact", "0001_initial"),
        ("door_locks", "0001_initial"),
        ("maintenance", "0001_initial"),
        ("payments", "0001_initial"),
    ]

    operations = []
