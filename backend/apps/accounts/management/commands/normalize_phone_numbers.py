"""
Normalize ``User.phone`` (DB column ``mobile``) to E.164 using ``phonenumbers``.

  python manage.py normalize_phone_numbers --dry-run
  python manage.py normalize_phone_numbers --output-report=reports/phones.json
"""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.phone_normalizer import (
    compact_phone,
    normalize_phone_try_regions,
    region_from_nationality,
)


class Command(BaseCommand):
    help = "Normalize user phone numbers to E.164 (+country + national)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report only; do not write to the database.",
        )
        parser.add_argument(
            "--batch-size",
            type=int,
            default=500,
            help="Progress log interval / chunk size for iterator.",
        )
        parser.add_argument(
            "--output-report",
            type=str,
            default="phone_normalization_report.json",
            help="JSON report path (created/overwritten).",
        )
        parser.add_argument(
            "--duplicate-threshold",
            type=int,
            default=30,
            help="Flag normalized numbers shared by at least this many users.",
        )
        parser.add_argument(
            "--guess-regions",
            type=str,
            default="",
            help=(
                "Comma-separated ISO2 regions to try when nationality is missing "
                "(default: PHONE_NORMALIZE_GUESS_REGIONS in settings). "
                "Pass a single dot '.' to disable guessing."
            ),
        )
        parser.add_argument(
            "--report-invalid-limit",
            type=int,
            default=200,
            help="Max invalid rows to include in JSON report (0 = none).",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        batch_size = max(1, options["batch_size"])
        report_path = Path(options["output_report"]).expanduser().resolve()
        dup_threshold = max(2, options["duplicate_threshold"])
        report_invalid_limit = max(0, options["report_invalid_limit"])
        guess_arg = (options.get("guess_regions") or "").strip()
        if guess_arg == ".":
            guess_regions: tuple[str, ...] = ()
        elif guess_arg:
            guess_regions = tuple(
                x.strip().upper()
                for x in guess_arg.split(",")
                if len(x.strip()) == 2 and x.strip().isalpha()
            )
        else:
            guess_regions = getattr(
                settings, "PHONE_NORMALIZE_GUESS_REGIONS", ("EG", "SA", "AE")
            )

        self.stdout.write(self.style.SUCCESS("Phone normalization starting…"))
        if guess_regions:
            self.stdout.write(
                self.style.NOTICE(f"Region guess order (after nationality): {', '.join(guess_regions)}")
            )
        else:
            self.stdout.write(self.style.WARNING("No guess regions — only nationality / intl +digits apply."))

        qs = User.objects.exclude(phone__isnull=True).exclude(phone="").order_by("pk")
        total = qs.count()
        self.stdout.write(f"Users with non-empty phone: {total}")
        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN — no DB updates"))

        stats = {
            "total_with_phone": total,
            "normalized": 0,
            "unchanged": 0,
            "invalid_left_as_is": 0,
            "errors": 0,
            "changes": [],
            "frequent_normalized_numbers": {},
        }
        norm_ids: dict[str, list[int]] = defaultdict(list)
        processed = 0
        invalid_logged = 0
        first_error_msg: str | None = None

        for user in qs.iterator(chunk_size=batch_size):
            processed += 1
            if processed % batch_size == 0:
                self.stdout.write(f"  … processed {processed}/{total}")
            original = (user.phone or "").strip()
            try:
                region = region_from_nationality(
                    (user.nationality or "").strip() if user.nationality else None
                )
                chain: list[str | None] = []
                if region:
                    chain.append(region)
                for g in guess_regions:
                    if g and g not in chain:
                        chain.append(g)
                normalized = normalize_phone_try_regions(original, chain)

                if not normalized:
                    stats["invalid_left_as_is"] += 1
                    if report_invalid_limit == 0 or invalid_logged < report_invalid_limit:
                        invalid_logged += 1
                        stats["changes"].append(
                            {
                                "user_id": user.pk,
                                "email": user.email,
                                "original": original,
                                "normalized": None,
                                "status": "invalid",
                                "error": "Could not parse as valid national or international number",
                            }
                        )
                    continue

                norm_ids[normalized].append(user.pk)

                if compact_phone(original) == normalized:
                    stats["unchanged"] += 1
                    continue

                stats["normalized"] += 1
                stats["changes"].append(
                    {
                        "user_id": user.pk,
                        "email": user.email,
                        "original": original,
                        "normalized": normalized,
                        "status": "normalized",
                    }
                )
                if not dry_run:
                    with transaction.atomic():
                        User.objects.filter(pk=user.pk).update(phone=normalized)

            except Exception as exc:
                stats["errors"] += 1
                stats["changes"].append(
                    {
                        "user_id": user.pk,
                        "email": user.email,
                        "original": original,
                        "error": str(exc),
                        "status": "error",
                    }
                )

        for norm, ids in norm_ids.items():
            if len(ids) >= dup_threshold:
                stats["frequent_normalized_numbers"][norm] = ids

        report_path.parent.mkdir(parents=True, exist_ok=True)
        with open(report_path, "w", encoding="utf-8") as f:
            json.dump(stats, f, indent=2, ensure_ascii=False)

        self.stdout.write(self.style.SUCCESS("=" * 60))
        self.stdout.write(self.style.SUCCESS("PHONE NORMALIZATION COMPLETE"))
        self.stdout.write(self.style.SUCCESS("=" * 60))
        self.stdout.write(f"Total with phone: {stats['total_with_phone']}")
        self.stdout.write(f"Normalized (changed): {stats['normalized']}")
        self.stdout.write(f"Unchanged: {stats['unchanged']}")
        self.stdout.write(f"Invalid / left as-is: {stats['invalid_left_as_is']}")
        self.stdout.write(f"Errors: {stats['errors']}")
        self.stdout.write(
            f"Frequent duplicate normalized (≥{dup_threshold} users): "
            f"{len(stats['frequent_normalized_numbers'])}"
        )
        self.stdout.write(self.style.SUCCESS("=" * 60))
        if dry_run:
            self.stdout.write(
                self.style.WARNING("Dry run only — run without --dry-run to apply updates.")
            )
        if stats["invalid_left_as_is"] > invalid_logged:
            self.stdout.write(
                self.style.WARNING(
                    f"({stats['invalid_left_as_is'] - invalid_logged} invalid rows omitted from "
                    f"report; raise --report-invalid-limit or inspect DB.)"
                )
            )
        if first_error_msg:
            self.stdout.write(self.style.ERROR(f"First error: {first_error_msg}"))
        self.stdout.write(f"Report: {report_path}")
