# Data migration: normalize User.phone (mobile) to E.164 where possible.

from django.conf import settings
from django.db import migrations


def forwards(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    from apps.accounts.phone_normalizer import (
        compact_phone,
        normalize_phone_try_regions,
        region_from_nationality,
    )

    batch: list = []
    batch_size = 500

    def flush():
        nonlocal batch
        if batch:
            User.objects.bulk_update(batch, ["phone"])
            batch = []

    for user in (
        User.objects.exclude(phone__isnull=True)
        .exclude(phone="")
        .order_by("pk")
        .iterator(chunk_size=batch_size)
    ):
        original = (user.phone or "").strip()
        region = region_from_nationality(
            (user.nationality or "").strip() if user.nationality else None
        )
        chain: list[str | None] = []
        if region:
            chain.append(region)
        for g in getattr(settings, "PHONE_NORMALIZE_GUESS_REGIONS", ()):
            if g and g not in chain:
                chain.append(g)
        normalized = normalize_phone_try_regions(original, chain)
        if not normalized:
            continue
        if compact_phone(original) == normalized:
            continue
        user.phone = normalized
        batch.append(user)
        if len(batch) >= batch_size:
            flush()
    flush()


def backwards(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_oauth_login_log"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
