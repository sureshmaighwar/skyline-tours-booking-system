"""Deterministic pbkdf2_sha256 hashes matching apps.core.password_hashers.PBKDF2PasswordHasher260K."""
from __future__ import annotations

import base64
import hashlib


def encode(password: str, salt: str, iterations: int = 260_000) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        iterations,
        32,
    )
    b64 = base64.b64encode(dk).decode("ascii").strip()
    return f"pbkdf2_sha256${iterations}${salt}${b64}"


GROUPS = [
    ("HASH_SUPER", "Stayline@2026!", "st_su1"),
    ("HASH_MANAGER", "Manager@2026!", "st_mg1"),
    ("HASH_RECEPTION", "Reception@2026!", "st_rc1"),
    ("HASH_CUSTOMER", "Customer@2026!", "st_cu1"),
    ("HASH_STAFF", "Staff@2026!", "st_sf1"),
    ("HASH_HOUSEKEEPING", "Housekeeping@2026!", "st_hk1"),
    ("HASH_MAINTENANCE", "Maintenance@2026!", "st_mt1"),
]

if __name__ == "__main__":
    for name, pw, salt in GROUPS:
        h = encode(pw, salt)
        print(f"-- {name} len={len(h)}")
        print(h)
