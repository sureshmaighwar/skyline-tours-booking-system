"""
Standalone (no Django): PBKDF2-SHA256 260k iterations matching apps.core.password_hashers.PBKDF2PasswordHasher260K.
Run: python scripts/compute_seed_password_hashes.py
"""
from __future__ import annotations

import base64
import hashlib

ITERATIONS = 260000


def encode(password: str, salt: str) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        ITERATIONS,
        dklen=32,
    )
    b64 = base64.b64encode(dk).decode("ascii").strip()
    return f"pbkdf2_sha256${ITERATIONS}${salt}${b64}"


def main() -> None:
    # Fixed salts (no '$' character) — deterministic hashes for SQL seed files.
    rows = [
        ("superadmin", "Stayline@2026!", "KdR7XmNqP8vLwZ2HgF3nTb"),
        ("manager", "Manager@2026!", "MgSalt01KdR7XmNqP8vLw"),
        ("reception", "Reception@2026!", "RcSalt02KdR7XmNqP8vLw"),
        ("customer", "Customer@2026!", "CuSalt03KdR7XmNqP8vLw"),
        ("staff", "Staff@2026!", "StSalt04KdR7XmNqP8vLw"),
        ("housekeeping", "Housekeeping@2026!", "HkSalt05KdR7XmNqP8vLw"),
        ("maintenance", "Maintenance@2026!", "MtSalt06KdR7XmNqP8vLw"),
    ]
    for label, pw, salt in rows:
        print(f"-- {label}")
        print(encode(pw, salt))
        print()


if __name__ == "__main__":
    main()
