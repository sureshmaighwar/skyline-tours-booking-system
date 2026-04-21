"""Print a random value suitable for CARDLOCK_INGEST_SECRET (and Bearer in config.json)."""
import secrets

if __name__ == "__main__":
    print(secrets.token_urlsafe(48))
