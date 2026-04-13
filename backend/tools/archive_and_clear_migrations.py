"""
One-off: copy apps/*/migrations/0*.py to docs/migrations_archive_2026-03-30/, then delete 0*.py.
Run from backend/: python tools/archive_and_clear_migrations.py
"""
from __future__ import annotations

import shutil
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
APPS = BACKEND / "apps"
ARCHIVE = BACKEND / "docs" / "migrations_archive_2026-03-30"


def main() -> None:
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    copied = 0
    for app_dir in sorted(APPS.iterdir()):
        if not app_dir.is_dir():
            continue
        mig = app_dir / "migrations"
        if not mig.is_dir():
            continue
        dest = ARCHIVE / app_dir.name
        dest.mkdir(parents=True, exist_ok=True)
        for f in sorted(mig.glob("0*.py")):
            shutil.copy2(f, dest / f.name)
            copied += 1
    print(f"Archived {copied} migration files to {ARCHIVE}")

    removed = 0
    for app_dir in sorted(APPS.iterdir()):
        mig = app_dir / "migrations"
        if not mig.is_dir():
            continue
        for f in mig.glob("0*.py"):
            f.unlink()
            removed += 1
    print(f"Removed {removed} migration files from apps/*/migrations/")


if __name__ == "__main__":
    main()
