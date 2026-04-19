"""
Test settings: same as config.settings but force SQLite and in-memory cache.
Use with pytest: DJANGO_SETTINGS_MODULE=config.settings_test
"""
from pathlib import Path

from django.db.backends.signals import connection_created

from .settings import *  # noqa: F401, F403

# SQLite file (not :memory:) so all DB connections share one DB during tests.
# :memory: is per-connection; migrations + ORM could see different empty DBs.
_TEST_SQLITE = Path(BASE_DIR) / "test_db.sqlite3"  # noqa: F405

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": str(_TEST_SQLITE),
        # Threaded tests (e.g. performance smoke) need waits + WAL or SQLite returns
        # "database table is locked" under concurrent readers.
        "OPTIONS": {
            "timeout": 30,
        },
    }
}


def _sqlite_test_connection_pragmas(sender, connection, **kwargs):
    if connection.vendor != "sqlite":
        return
    try:
        with connection.cursor() as cursor:
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA busy_timeout=30000")
    except Exception:
        pass


connection_created.connect(_sqlite_test_connection_pragmas)

# accounts uses SeparateDatabaseAndState without creating users/user_types on DB.
# Bootstrap those tables on first SQLite connection so migrate (allauth, tokens) succeeds.
ENSURE_SQLITE_AUTH_TABLES = True

# SystemHealthLog is managed=False (no migration); skip DB writes in tests.
PERSIST_SYSTEM_HEALTH_LOG = False

# RateLimitMiddleware allows only 10 req/min on /api/auth/*; full suite exceeds that.
RATE_LIMITING_ENABLED = False

# Relax DRF throttle buckets (view-level AuthAnonThrottle etc.). Do not derive from
# imported dict alone: the full suite hits auth_anon exactly 10 times in test_auth_api,
# then test_views is the 11th — must override every scope explicitly.
REST_FRAMEWORK = {  # noqa: F405
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_RATES": {
        "anon": "100000/m",
        "user": "100000/m",
        "auth_anon": "100000/m",
        "auth_user": "100000/m",
        "password_reset": "100000/m",
        "lock_control": "100000/m",
        "reservation_create": "100000/m",
        "system_health": "100000/m",
        "token_refresh": "100000/m",
        "admin_api": "100000/m",
    },
}

# Use local memory cache so tests don't require Redis
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test",
    }
}

# Celery: no Redis in CI/local tests; eager avoids broker/result backend connections on .delay()
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_BROKER_URL = "memory://"
CELERY_RESULT_BACKEND = "cache+memory://"

# Optional: use locmem for channel layer in tests (avoids Redis)
# Uncomment if WebSocket tests fail due to Redis:
# CHANNEL_LAYERS = {
#     "default": {"BACKEND": "channels.layers.inmemory.InMemoryChannelLayer"}
# }
