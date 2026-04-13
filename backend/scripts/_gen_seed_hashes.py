"""One-off: print Django password hashes for seed_complete.sql (run from backend with Django)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.contrib.auth.hashers import make_password

# Same passwords as seed_data.py / prompt
SPECS = [
    ("superadmin", "Stayline@2026!"),
    ("manager1", "Manager@2026!"),
    ("manager2", "Manager@2026!"),
    ("reception1", "Reception@2026!"),
    ("reception2", "Reception@2026!"),
    ("reception3", "Reception@2026!"),
    ("customer1", "Customer@2026!"),
    ("customer2", "Customer@2026!"),
    ("customer3", "Customer@2026!"),
    ("customer4", "Customer@2026!"),
    ("customer5", "Customer@2026!"),
    ("staff1", "Staff@2026!"),
    ("staff2", "Staff@2026!"),
    ("housekeeping1", "Housekeeping@2026!"),
    ("housekeeping2", "Housekeeping@2026!"),
    ("housekeeping3", "Housekeeping@2026!"),
    ("maintenance1", "Maintenance@2026!"),
    ("maintenance2", "Maintenance@2026!"),
]

for username, plain in SPECS:
    h = make_password(plain)
    if len(h) > 128:
        print(f"WARNING {username} hash len {len(h)}", file=sys.stderr)
    print(f"{username}\t{h}")
