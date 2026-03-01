"""
Test settings: same as config.settings but force SQLite and in-memory cache.
Use with pytest: DJANGO_SETTINGS_MODULE=config.settings_test
"""
from .settings import *  # noqa: F401, F403

# Force SQLite in-memory so tests never touch PostgreSQL
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

# Use local memory cache so tests don't require Redis
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test",
    }
}

# Optional: use locmem for channel layer in tests (avoids Redis)
# Uncomment if WebSocket tests fail due to Redis:
# CHANNEL_LAYERS = {
#     "default": {"BACKEND": "channels.layers.inmemory.InMemoryChannelLayer"}
# }
