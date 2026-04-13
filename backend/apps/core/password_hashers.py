"""PBKDF2 with 260000 iterations (project security requirement)."""
from django.contrib.auth.hashers import PBKDF2PasswordHasher


class PBKDF2PasswordHasher260K(PBKDF2PasswordHasher):
    """
    Matches requested iteration count; Django 5.x default is higher — this stays explicit.
    """

    algorithm = "pbkdf2_sha256"
    iterations = 260000
