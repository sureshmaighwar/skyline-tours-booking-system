"""
AES-256 encryption for door lock card_id and access_code.
"""
import base64
import hashlib
import os
from django.conf import settings

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def _get_key():
    """Derive 32-byte key from LOCK_ENCRYPTION_KEY or SECRET_KEY."""
    raw = getattr(settings, "LOCK_ENCRYPTION_KEY", None) or settings.SECRET_KEY
    if isinstance(raw, str):
        raw = raw.encode("utf-8")
    return hashlib.sha256(raw).digest()


def encrypt(plaintext: str) -> str:
    if not plaintext:
        return ""
    key = _get_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ct = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
    return base64.b64encode(nonce + ct).decode("ascii")


def decrypt(ciphertext_b64: str) -> str:
    if not ciphertext_b64:
        return ""
    key = _get_key()
    aesgcm = AESGCM(key)
    raw = base64.b64decode(ciphertext_b64.encode("ascii"))
    nonce, ct = raw[:12], raw[12:]
    return aesgcm.decrypt(nonce, ct, None).decode("utf-8")
