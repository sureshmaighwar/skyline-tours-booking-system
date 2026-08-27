"""
Django settings for Skyline Tours Room Booking System.
Django 5.x with PostgreSQL, Redis, CORS, and security.
"""

import os
import sys
from pathlib import Path
from urllib.parse import urlunparse, urlparse

# Load .env from project root (skyline_booking/.env) if present
from dotenv import load_dotenv
from corsheaders.defaults import default_headers
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent
# override=True: values in .env must win over pre-set env (e.g. systemd
# Environment= from an old Postgres tunnel like 127.0.0.1:15432). Without this,
# load_dotenv leaves stale POSTGRES_* in place and Django never sees the file.
load_dotenv(ROOT_DIR / ".env", override=True)


def _normalize_redis_localhost_on_windows() -> None:
    """
    Docker Desktop on Windows publishes Redis on IPv4; `localhost` may resolve to ::1 first.
    Celery/kombu and some clients then see "connection forcibly closed" (10054) mid-read.
    Rewrite redis://localhost → redis://127.0.0.1 for standard env keys. Disable with
    REDIS_USE_IPV4_LOOPBACK=0 if you rely on IPv6 loopback.
    """
    if sys.platform != "win32":
        return
    if os.environ.get("REDIS_USE_IPV4_LOOPBACK", "1").lower() in ("0", "false", "no"):
        return
    for key in (
        "REDIS_URL",
        "CHANNELS_REDIS_URL",
        "CELERY_BROKER_URL",
        "CELERY_RESULT_BACKEND",
    ):
        raw = (os.environ.get(key) or "").strip()
        if not raw:
            continue
        if raw.startswith("redis://localhost:"):
            os.environ[key] = "redis://127.0.0.1:" + raw[len("redis://localhost:") :]
        elif raw.startswith("rediss://localhost:"):
            os.environ[key] = "rediss://127.0.0.1:" + raw[len("rediss://localhost:") :]


_normalize_redis_localhost_on_windows()


def _running_tests() -> bool:
    """True during ``manage.py test``, pytest, or when RUNNING_TESTS=1 (used for DB + cache)."""
    if os.environ.get("RUNNING_TESTS") == "1":
        return True
    if "pytest" in sys.argv:
        return True
    if any(arg == "test" for arg in sys.argv):
        return True
    return False


# Build paths

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes")

# SECURITY WARNING: keep the secret key used in production secret!
# Production: DJANGO_SECRET_KEY is mandatory. Local/tests: dev-only fallback when DEBUG or tests.
_django_secret = (os.environ.get("DJANGO_SECRET_KEY") or "").strip()
if _django_secret:
    SECRET_KEY = _django_secret
elif DEBUG or _running_tests():
    SECRET_KEY = "django-insecure-local-dev-only-not-for-production"
else:
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY must be set to a long random value when DJANGO_DEBUG is false."
    )

# website_sync / CardLock MDB agent: Bearer token or X-Cardlock-Ingest-Key must match this value.
CARDLOCK_INGEST_SECRET = os.environ.get("CARDLOCK_INGEST_SECRET", "").strip()
# Optional: Django reads CardLock.mdb directly (Windows + Microsoft Access ODBC driver + pyodbc).
CARDLOCK_DATABASE_PATH = os.environ.get("CARDLOCK_DATABASE_PATH", "").strip()
# Never default a real vendor password in code; set CARDLOCK_DATABASE_PASSWORD in .env when needed.
CARDLOCK_DATABASE_PASSWORD = os.environ.get("CARDLOCK_DATABASE_PASSWORD", "").strip()
CARDLOCK_ODBC_DRIVER = os.environ.get(
    "CARDLOCK_ODBC_DRIVER", "Microsoft Access Driver (*.mdb, *.accdb)"
).strip()

# DJANGO_ALLOWED_HOSTS is an alias for ALLOWED_HOSTS (comma-separated). Tests need testserver.
_allowed_raw = (os.environ.get("DJANGO_ALLOWED_HOSTS") or os.environ.get("ALLOWED_HOSTS", "")).strip()
if _running_tests():
    ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]
elif _allowed_raw:
    ALLOWED_HOSTS = [h.strip() for h in _allowed_raw.split(",") if h.strip()]
elif DEBUG:
    ALLOWED_HOSTS = ["localhost", "127.0.0.1", ".localhost", "host.docker.internal"]
else:
    raise ImproperlyConfigured(
        "ALLOWED_HOSTS or DJANGO_ALLOWED_HOSTS must be set when DJANGO_DEBUG is false "
        "(comma-separated, e.g. staylinebooking.com,www.staylinebooking.com)."
    )

# Nginx / another reverse proxy terminates TLS; Gunicorn sees HTTP on a unix socket or loopback.
# Set TRUST_BEHIND_PROXY=1 and send X-Forwarded-Proto / Host from Nginx so is_secure(), CSRF, and
# SECURE_SSL_REDIRECT behave correctly.
_TRUST_BEHIND_PROXY = os.environ.get("TRUST_BEHIND_PROXY", "").strip().lower() in ("1", "true", "yes")
if _TRUST_BEHIND_PROXY:
    USE_X_FORWARDED_HOST = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Nginx / another reverse proxy terminates TLS; Gunicorn sees HTTP on a unix socket or loopback.
# Set TRUST_BEHIND_PROXY=1 and send X-Forwarded-Proto / Host from Nginx so is_secure(), CSRF, and
# SECURE_SSL_REDIRECT behave correctly.
_TRUST_BEHIND_PROXY = os.environ.get("TRUST_BEHIND_PROXY", "").strip().lower() in ("1", "true", "yes")
if _TRUST_BEHIND_PROXY:
    USE_X_FORWARDED_HOST = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Application definition (accounts must be before auth for AUTH_USER_MODEL)
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.sites",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "apps.accounts",
    "django.contrib.auth",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "allauth.socialaccount.providers.facebook",
    "social_django",
    "channels",
    "django_celery_beat",
    "django_celery_results",
    "apps.rooms",
    "apps.bookings",
    "apps.door_locks",
    "apps.payments",
    "apps.maintenance",
    "apps.admin",
    "apps.contact",
    "apps.emails",
    "apps.core",
]

SITE_ID = 1

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "apps.core.middleware.sanitization.SanitizeQueryMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "config.request_id_middleware.RequestIDMiddleware",
    "config.middleware.JWTRequestUserMiddleware",
    "config.middleware.RoleContextMiddleware",
    "config.middleware.RoleBasedAccessMiddleware",
    "config.middleware.RateLimitMiddleware",
    "config.security_middleware.SecurityHeadersMiddleware",
    "config.logging_middleware.RequestLoggingMiddleware",
    "apps.core.middleware.error_logging_middleware.ErrorLoggingMiddleware",
    "config.logging_middleware.FailedLoginLoggingMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# Database - PostgreSQL
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "skyline_booking"),
        "USER": os.environ.get("POSTGRES_USER", "postgres"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "postgres"),
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
        "OPTIONS": {"connect_timeout": 10},
    }
}

if not DEBUG and not _running_tests():
    _pg_pwd = (os.environ.get("POSTGRES_PASSWORD") or "").strip()
    if not _pg_pwd:
        raise ImproperlyConfigured(
            "POSTGRES_PASSWORD must be set when DJANGO_DEBUG is false (empty passwords are not allowed in production)."
        )

def _channels_redis_url() -> str:
    """
    Django Channels must use its own Redis logical DB (default 3) so it does not clash
    with django-redis cache (0) and Celery (1, 2). Override with CHANNELS_REDIS_URL.
    """
    explicit = os.environ.get("CHANNELS_REDIS_URL", "").strip()
    if explicit:
        return explicit
    base = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
    try:
        p = urlparse(base)
        return urlunparse((p.scheme, p.netloc, "/3", p.params, p.query, p.fragment))
    except Exception:
        return "redis://127.0.0.1:6379/3"


# Redis - cache and Celery broker (optional: set USE_LOCAL_CACHE=1 in .env to run without Redis).
# Tests use LocMem so ``cache.clear()`` and rate-limit code work without a local Redis server.
_USE_LOCAL_CACHE = os.environ.get("USE_LOCAL_CACHE", "").lower() in ("1", "true", "yes")
if _USE_LOCAL_CACHE or _running_tests():
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "skyline-default",
        }
    }
else:
    _redis_max_conn = int(os.environ.get("REDIS_MAX_CONNECTIONS", "50"))
    _redis_health_check = int(os.environ.get("REDIS_HEALTH_CHECK_INTERVAL", "30"))
    CACHES = {
        "default": {
            "BACKEND": "django_redis.cache.RedisCache",
            "LOCATION": os.environ.get("REDIS_URL", "redis://localhost:6379/0"),
            "OPTIONS": {
                "CLIENT_CLASS": "django_redis.client.DefaultClient",
                # If Redis is down or misconfigured, do not block requests for minutes; treat cache as a miss.
                "IGNORE_EXCEPTIONS": True,
                "CONNECTION_POOL_KWARGS": {
                    # Shorter defaults when Redis is not running (dev) avoid multi-second stalls per cache op
                    "socket_connect_timeout": int(os.environ.get("REDIS_SOCKET_CONNECT_TIMEOUT", "1")),
                    "socket_timeout": int(os.environ.get("REDIS_SOCKET_TIMEOUT", "2")),
                    "max_connections": _redis_max_conn,
                    "retry_on_timeout": True,
                    "health_check_interval": _redis_health_check,
                },
            },
        }
    }

# Celery
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/1")
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://localhost:6379/2")
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = "UTC"
CELERY_RESULT_EXTENDED = True
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_TIME_LIMIT = int(os.environ.get("CELERY_TASK_TIME_LIMIT", "300"))
CELERY_TASK_SOFT_TIME_LIMIT = int(os.environ.get("CELERY_TASK_SOFT_TIME_LIMIT", "240"))
# Celery 5.3+: retry broker connection on startup (helps transient Docker/Redis restarts).
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BROKER_CONNECTION_RETRY = True

CELERY_BEAT_SCHEDULE = {
    "release-expired-holds": {
        "task": "apps.bookings.tasks.release_expired_holds",
        "schedule": 60.0,  # every minute
    },
    "send-booking-reminders": {
        "task": "apps.emails.tasks.send_booking_reminder",
        "schedule": 60 * 60 * 24,  # daily; run at 9 AM via crontab in production
    },
    "send-checkout-thankyou": {
        "task": "apps.emails.tasks.send_checkout_thankyou",
        "schedule": 60 * 60 * 24,  # daily; run at 10 AM via crontab in production
    },
    "handle-payment-timeout": {
        "task": "apps.payments.tasks.handle_payment_timeout",
        "schedule": 60 * 5,  # every 5 minutes
    },
    "send-payment-reminders": {
        "task": "apps.payments.tasks.send_payment_reminder_emails",
        "schedule": 60 * 60 * 24,  # daily
    },
    "check-recurring-errors": {
        "task": "apps.admin.tasks.check_recurring_errors",
        "schedule": 60 * 5,
    },
    "cleanup-old-health-logs": {
        "task": "apps.admin.tasks.cleanup_old_health_logs",
        "schedule": 60 * 60 * 24,
    },
    "auto-expire-alerts": {
        "task": "apps.admin.tasks.auto_expire_alerts",
        "schedule": 60 * 10,
    },
    "run-health-check": {
        "task": "apps.admin.tasks.run_health_check",
        "schedule": 60 * 5,
    },
}

# Optional: ingest Booking.com scraper JSON on an interval (shared path with scraper output).
_BOOKING_COM_STATE_JSON_PATH = os.environ.get("BOOKING_COM_STATE_JSON_PATH", "").strip()
# Default 300s (5 min): scraper often writes less frequently; override via .env.
_BOOKING_COM_INGEST_INTERVAL = float(os.environ.get("BOOKING_COM_INGEST_INTERVAL_SECONDS", "300"))
if _BOOKING_COM_STATE_JSON_PATH:
    CELERY_BEAT_SCHEDULE["ingest-booking-com-json"] = {
        "task": "apps.bookings.tasks.ingest_booking_com_from_file",
        "schedule": _BOOKING_COM_INGEST_INTERVAL,
    }

# CardLock: Stayline ingests via HTTP POST from website_sync (no MDB reader in Django).
# Optional beat task logs ingest health (counts / last event) for monitoring. Set to 0 to disable.
_CARDLOCK_BEAT_INTERVAL = float(os.environ.get("CARDLOCK_INGEST_BEAT_INTERVAL_SECONDS", "120"))
if _CARDLOCK_BEAT_INTERVAL > 0:
    CELERY_BEAT_SCHEDULE["sync-door-lock-ingest-heartbeat"] = {
        "task": "apps.door_locks.tasks.sync_door_lock_data",
        "schedule": _CARDLOCK_BEAT_INTERVAL,
    }

# Booking.com OTA ingest (API + management command)
BOOKING_COM_INGEST_SECRET = os.environ.get("BOOKING_COM_INGEST_SECRET", "").strip()
BOOKING_COM_FALLBACK_ROOM_NUMBER = os.environ.get("BOOKING_COM_FALLBACK_ROOM_NUMBER", "").strip()
BOOKING_COM_RECONCILE_ON_INGEST = os.environ.get(
    "BOOKING_COM_RECONCILE_ON_INGEST", "1"
).strip() in ("1", "true", "yes")
BOOKING_COM_STATE_JSON_PATH = _BOOKING_COM_STATE_JSON_PATH
# Optional: path to ``scraped_reservations_report.json`` (or mount from scraper container) for GET export API.
BOOKING_COM_SCRAPER_REPORT_PATH = os.environ.get("BOOKING_COM_SCRAPER_REPORT_PATH", "").strip()

# Django Channels - Redis as channel layer (use in-memory when USE_LOCAL_CACHE=1)
if _USE_LOCAL_CACHE:
    CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
    }
else:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [_channels_redis_url()]},
        }
    }

# Password validation (Django defaults + strength: 8 chars, upper, lower, number, special)
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
    {"NAME": "apps.accounts.validators.PasswordStrengthValidator"},
]

# Internationalization
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# Static and media
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "static"] if (BASE_DIR / "static").exists() else []

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

# Email (development: console; production: SendGrid API or SMTP e.g. Gmail)
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "bookings@skylinetours.com")
SERVER_EMAIL = os.environ.get("SERVER_EMAIL", "support@skylinetours.com")
SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "").strip()
# SMTP (Gmail, Microsoft 365, etc.) — use App Password for Gmail when 2FA is on.
EMAIL_HOST = os.environ.get("EMAIL_HOST", "").strip()
EMAIL_HOST_USER = (os.environ.get("EMAIL_HOST_USER") or os.environ.get("EMAIL_USER", "")).strip()
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "true").lower() in ("true", "1", "yes")
EMAIL_USE_SSL = os.environ.get("EMAIL_USE_SSL", "false").lower() in ("true", "1", "yes")
# Gmail SMTP via XOAUTH2 (same pattern as smtplib AUTH XOAUTH2 + refresh token). Optional dedicated
# client vars so mail can use a Desktop OAuth app while social login uses a Web client.
GMAIL_OAUTH_CLIENT_ID = (
    os.environ.get("GMAIL_SMTP_OAUTH_CLIENT_ID")
    or os.environ.get("GOOGLE_CLIENT_ID")
    or os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")
).strip()
GMAIL_OAUTH_CLIENT_SECRET = (
    os.environ.get("GMAIL_SMTP_OAUTH_CLIENT_SECRET")
    or os.environ.get("GOOGLE_CLIENT_SECRET")
    or os.environ.get("GOOGLE_OAUTH_CLIENT_SECRET", "")
).strip()
GMAIL_OAUTH_REFRESH_TOKEN = (
    os.environ.get("GMAIL_SMTP_OAUTH_REFRESH_TOKEN") or os.environ.get("GOOGLE_REFRESH_TOKEN", "")
).strip()
# IMAP is only for reading mail in an email client; Django does not use it to send. Optional reference:
IMAP_HOST = os.environ.get("IMAP_HOST", "").strip()
IMAP_PORT = int(os.environ.get("IMAP_PORT", "993"))
# Where contact-form submissions are emailed (comma-separated). If unset, code falls back to ADMINS; set explicitly for production.
_contact_raw = os.environ.get("CONTACT_ADMIN_EMAIL", "").strip()
CONTACT_ADMIN_EMAIL = (
    [x.strip() for x in _contact_raw.split(",") if x.strip()] if _contact_raw else None
)
# HTML email branding (apps/emails templates)
EMAIL_COMPANY_NAME = os.environ.get("EMAIL_COMPANY_NAME", "Skyline Egypt Tours")
EMAIL_COMPANY_TAGLINE = os.environ.get("EMAIL_COMPANY_TAGLINE", "Luxury stays & tours")
EMAIL_COMPANY_ADDRESS = os.environ.get("EMAIL_COMPANY_ADDRESS", "").strip()
EMAIL_BRAND_LOGO_URL = os.environ.get("EMAIL_BRAND_LOGO_URL", "").strip()
EMAIL_PUBLIC_CONTACT = (
    os.environ.get("EMAIL_PUBLIC_CONTACT", "").strip() or SERVER_EMAIL or DEFAULT_FROM_EMAIL
)
# Short “about us” copy shown in HTML emails (plain text; use \n for new lines in .env or a single paragraph).
EMAIL_COMPANY_DESCRIPTION = (os.environ.get("EMAIL_COMPANY_DESCRIPTION", "") or "").replace("\\n", "\n").strip()
# Comma-separated ops inboxes for internal alerts (e.g. new room in catalog). Empty = skip internal room emails.
_int_alerts = os.environ.get("EMAIL_INTERNAL_ALERTS", "").strip()
EMAIL_INTERNAL_ALERTS = [x.strip() for x in _int_alerts.split(",") if x.strip()] if _int_alerts else []
EMAIL_NOTIFY_BOOKING_UPDATES = os.environ.get("EMAIL_NOTIFY_BOOKING_UPDATES", "true").lower() in (
    "true",
    "1",
    "yes",
)
EMAIL_INTERNAL_ROOM_UPDATES = os.environ.get("EMAIL_INTERNAL_ROOM_UPDATES", "true").lower() in (
    "true",
    "1",
    "yes",
)

EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend",
)
_gmail_oauth_smtp = bool(
    GMAIL_OAUTH_REFRESH_TOKEN
    and GMAIL_OAUTH_CLIENT_ID
    and GMAIL_OAUTH_CLIENT_SECRET
    and EMAIL_HOST_USER
    and not SENDGRID_API_KEY
    and (not EMAIL_HOST or "gmail" in EMAIL_HOST.lower())
)
if SENDGRID_API_KEY:
    EMAIL_BACKEND = "apps.emails.backends.SendGridBackend"
elif _gmail_oauth_smtp:
    if not EMAIL_HOST:
        EMAIL_HOST = "smtp.gmail.com"
    EMAIL_BACKEND = "apps.emails.smtp_oauth2.GmailOAuth2SMTPBackend"
elif EMAIL_HOST and EMAIL_HOST_USER and EMAIL_HOST_PASSWORD:
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_ADMIN_BCC = os.environ.get("EMAIL_ADMIN_BCC", "").split(",") if os.environ.get("EMAIL_ADMIN_BCC") else []
CANCELLATION_POLICY_URL = os.environ.get("CANCELLATION_POLICY_URL", "")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:8081")
EMAIL_VERIFY_URL = os.environ.get("EMAIL_VERIFY_URL", f"{FRONTEND_URL}/verify-email")
PASSWORD_RESET_URL = os.environ.get("PASSWORD_RESET_URL", f"{FRONTEND_URL}/reset-password")
# Google OAuth — id_token (POST /api/auth/google/) and social-auth (access_token)
_GOOGLE_CID = os.environ.get("GOOGLE_CLIENT_ID") or os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")
_GOOGLE_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET") or os.environ.get("GOOGLE_OAUTH_CLIENT_SECRET", "")
GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", _GOOGLE_CID)

# python-social-auth — same credentials as Google Cloud OAuth client
SOCIAL_AUTH_GOOGLE_OAUTH2_KEY = _GOOGLE_CID
SOCIAL_AUTH_GOOGLE_OAUTH2_SECRET = _GOOGLE_SECRET
SOCIAL_AUTH_GOOGLE_OAUTH2_SCOPE = [
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
]
SOCIAL_AUTH_GOOGLE_OAUTH2_EXTRA_ARGUMENTS = {
    "access_type": "offline",
    "approval_prompt": "auto",
}

SOCIAL_AUTH_FACEBOOK_KEY = os.environ.get("FACEBOOK_APP_ID", "")
SOCIAL_AUTH_FACEBOOK_SECRET = os.environ.get("FACEBOOK_APP_SECRET", "")
SOCIAL_AUTH_FACEBOOK_SCOPE = ["email", "public_profile"]
SOCIAL_AUTH_FACEBOOK_PROFILE_EXTRA_PARAMS = {
    "fields": "id, name, email, first_name, last_name, picture",
}

SOCIAL_AUTH_PIPELINE = (
    "social_core.pipeline.social_auth.social_details",
    "social_core.pipeline.social_auth.social_uid",
    "social_core.pipeline.social_auth.auth_allowed",
    "social_core.pipeline.social_auth.social_user",
    "social_core.pipeline.social_auth.associate_by_email",
    "social_core.pipeline.user.get_username",
    "social_core.pipeline.user.create_user",
    "social_core.pipeline.social_auth.associate_user",
    "social_core.pipeline.social_auth.load_extra_data",
    "social_core.pipeline.user.user_details",
    "apps.accounts.pipeline.save_extra_data",
)

LOGIN_REDIRECT_URL = os.environ.get(
    "LOGIN_REDIRECT_URL",
    f"{FRONTEND_URL.rstrip('/')}/",
)
LOGOUT_REDIRECT_URL = os.environ.get(
    "LOGOUT_REDIRECT_URL",
    f"{FRONTEND_URL.rstrip('/')}/",
)

# Map OAuth profile fields into custom User (python-social-auth)
SOCIAL_AUTH_USER_FIELDS = ["username", "email", "first_name", "last_name"]

# Door locks: encryption key (optional; falls back to SECRET_KEY), MQTT, HTTP backup
LOCK_ENCRYPTION_KEY = os.environ.get("LOCK_ENCRYPTION_KEY", "")
MQTT_BROKER = os.environ.get("MQTT_BROKER", "localhost")
MQTT_PORT = int(os.environ.get("MQTT_PORT", "8883"))
MQTT_USE_TLS = os.environ.get("MQTT_USE_TLS", "true").lower() in ("true", "1", "yes")
MQTT_TOPIC_PREFIX = os.environ.get("MQTT_TOPIC_PREFIX", "skyline/locks/")
LOCK_HTTP_BASE_URL = os.environ.get("LOCK_HTTP_BASE_URL", "http://localhost:8080/locks")
LOCK_CACHE_TIMEOUT = int(os.environ.get("LOCK_CACHE_TIMEOUT", "30"))

# Payment gateway (Skyline) - optional; used by apps.payments.payment_service
PAYMENT_GATEWAY_URL = os.environ.get("PAYMENT_GATEWAY_URL", "https://api.skyline-payment.example/v1")
PAYMENT_GATEWAY_API_KEY = os.environ.get("PAYMENT_GATEWAY_API_KEY", "")
PAYMENT_CALLBACK_BASE_URL = os.environ.get("PAYMENT_CALLBACK_BASE_URL", "http://localhost:8000")
PAYMENT_WEBHOOK_SECRET = os.environ.get("PAYMENT_WEBHOOK_SECRET", "")  # HMAC-SHA256 body signature
PAYMENT_WEBHOOK_API_KEY = os.environ.get("PAYMENT_WEBHOOK_API_KEY", "")  # Optional X-API-Key for webhook
PAYMENT_PENDING_TIMEOUT_MINUTES = int(os.environ.get("PAYMENT_PENDING_TIMEOUT_MINUTES", "30"))
# Booking tax rate (e.g. 0.10 = 10%) applied to room total
BOOKING_TAX_RATE = float(os.environ.get("BOOKING_TAX_RATE", "0.10"))

# Bulk phone cleanup: ISO regions to try when ``User.nationality`` is empty (Egypt/GCC first).
_phone_guess_raw = os.environ.get(
    "PHONE_NORMALIZE_GUESS_REGIONS",
    "EG,SA,AE,QA,KW,BH,OM,JO,LB,IQ,US,GB,IN,PK,FR,DE,ES,IT,RU,TR",
)
PHONE_NORMALIZE_GUESS_REGIONS = tuple(
    x.strip().upper()
    for x in _phone_guess_raw.split(",")
    if len(x.strip()) == 2 and x.strip().isalpha()
)

# Default primary key field type
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Test database: SQLite in-memory when running tests (avoids empty Postgres without public.users).
# accounts.0001 uses SeparateDatabaseAndState with empty DB ops for User on Postgres; RunPython bootstraps SQLite tests
# creates physical ``users`` on SQLite. Postgres test DBs must therefore use SQLite, or use external DDL.
# Covers: RUNNING_TESTS=1, pytest, ``manage.py test``, and wrappers (e.g. ``coverage run manage.py test``).
if _running_tests():
    DATABASES["default"] = {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }

# Custom user - use accounts.User so migrations work (required when custom User exists)
AUTH_USER_MODEL = "accounts.User"

# Password hashing — PBKDF2-SHA256 with 260000 iterations (project policy)
PASSWORD_HASHERS = [
    "apps.core.password_hashers.PBKDF2PasswordHasher260K",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.BCryptSHA256PasswordHasher",
]

# Request / upload limits (5 MB — align with apps.core.validators.MAX_UPLOAD_SIZE)
_DATA_UPLOAD_MAX = int(os.environ.get("DATA_UPLOAD_MAX_MEMORY_SIZE", str(5 * 1024 * 1024)))
DATA_UPLOAD_MAX_MEMORY_SIZE = _DATA_UPLOAD_MAX
DATA_UPLOAD_MAX_NUMBER_FIELDS = int(os.environ.get("DATA_UPLOAD_MAX_NUMBER_FIELDS", "1000"))
FILE_UPLOAD_MAX_MEMORY_SIZE = _DATA_UPLOAD_MAX

# JWT (simplejwt) - 15 min access, 7 day refresh; blacklist refresh on logout
from datetime import timedelta
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": False,
    # Must be False when rotation is off; True + no rotation can confuse simplejwt/blacklist.
    "BLACKLIST_AFTER_ROTATION": False,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Email + password auth for API; ModelBackend for admin; social + allauth for OAuth
AUTHENTICATION_BACKENDS = [
    "apps.accounts.backends.EmailAuthBackend",
    "social_core.backends.google.GoogleOAuth2",
    "social_core.backends.facebook.FacebookOAuth2",
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

# REST Framework
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": ["rest_framework.filters.SearchFilter", "rest_framework.filters.OrderingFilter"],
    "DEFAULT_THROTTLE_RATES": {
        # Align with apps.core.middleware.rate_limiting buckets (per minute)
        "anon": "100/m",
        "user": "100/m",
        "auth_anon": "10/m",
        "auth_user": "100/m",
        "password_reset": "5/m",
        "lock_control": "10/m",
        "reservation_create": "5/m",
        "system_health": "10/m",
        "token_refresh": "10/m",
        "admin_api": "50/m",
    },
}

# CORS - allow frontend and mobile app (Expo, custom scheme)
CORS_ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081,http://127.0.0.1:8081,exp://localhost,exp://127.0.0.1",
    ).split(",")
    if o.strip()
]
CORS_ALLOW_CREDENTIALS = True
CORS_PREFLIGHT_MAX_AGE = int(os.environ.get("CORS_PREFLIGHT_MAX_AGE", "86400"))
# Mobile/web axios sends X-Request-ID (api.ts); browsers preflight-reject if not listed here.
CORS_ALLOW_HEADERS = list(default_headers) + [
    "x-request-id",
    "x-csrftoken",
]
# CSRF trusted origins (same as CORS for form submissions from frontend / admin login)
_csrf_origins = os.environ.get("CSRF_TRUSTED_ORIGINS", "").strip()
if _csrf_origins:
    CSRF_TRUSTED_ORIGINS = [x.strip() for x in _csrf_origins.split(",") if x.strip()]
elif DEBUG:
    CSRF_TRUSTED_ORIGINS = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8081",
        "http://127.0.0.1:8081",
    ]
else:
    # Production: avoid silently trusting only localhost. Prefer CSRF_TRUSTED_ORIGINS in .env;
    # else derive from FRONTEND_URL and PAYMENT_CALLBACK_BASE_URL when they are absolute URLs.
    _csrf_fb: list[str] = []
    for _u in (FRONTEND_URL, PAYMENT_CALLBACK_BASE_URL):
        _v = (_u or "").strip().rstrip("/")
        if _v.startswith("http://") or _v.startswith("https://"):
            if _v not in _csrf_fb:
                _csrf_fb.append(_v)
    CSRF_TRUSTED_ORIGINS = _csrf_fb
# Allow Expo and custom scheme (no origin for mobile deep links)
CORS_ALLOW_ALL_ORIGINS = os.environ.get("CORS_ALLOW_ALL_ORIGINS", "false").lower() in ("true", "1", "yes")
if not CORS_ALLOW_ALL_ORIGINS:
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r"^exp://.*",
        r"^skyline://.*",
        r"^http://localhost:\d+$",
        r"^http://127\.0\.0\.1:\d+$",
        # Expo web / dev over LAN (Origin is the machine IP, not localhost)
        r"^http://192\.168\.\d{1,3}\.\d{1,3}:\d+$",
        r"^http://10\.\d{1,3}\.\d{1,3}\.\d{1,3}:\d+$",
        r"^http://172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}:\d+$",
    ]

# Secure cookie settings (httpOnly, secure in prod, sameSite)
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_AGE = int(os.environ.get("SESSION_COOKIE_AGE", "1209600"))  # default 2 weeks; use 1800 for 30 min inactivity
SESSION_SAVE_EVERY_REQUEST = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_HTTPONLY = False  # JS may need to read for forms
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SECURE = not DEBUG

# Security headers (Content-Security-Policy; relax in DEBUG)
SECURITY_REFERRER_POLICY = "strict-origin-when-cross-origin"
CSP_HEADER = os.environ.get("CSP_HEADER", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https:; frame-ancestors 'none'")

# django-allauth (web OAuth; API token-based OAuth at /api/auth/google and /api/auth/facebook)
ACCOUNT_EMAIL_REQUIRED = True
ACCOUNT_USERNAME_REQUIRED = True
ACCOUNT_EMAIL_VERIFICATION = "optional"
ACCOUNT_AUTHENTICATION_METHOD = "email"
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
    },
    "facebook": {
        "METHOD": "oauth2",
        "SCOPE": ["email", "public_profile"],
    },
}

# Security (tighten in production)
if not DEBUG:
    SECURE_BROWSER_XSS_FILTER = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    CSRF_COOKIE_SECURE = True
    SESSION_COOKIE_SECURE = True
    # Behind Nginx: prefer terminating redirects at Nginx; Django redirect needs correct proxy proto.
    _ssl_redirect_default = "false" if _TRUST_BEHIND_PROXY else "true"
    _ssl_redirect_raw = os.environ.get("SECURE_SSL_REDIRECT", _ssl_redirect_default)
    SECURE_SSL_REDIRECT = _ssl_redirect_raw.strip().lower() in ("true", "1", "yes")
else:
    SECURE_SSL_REDIRECT = False

# django check --deploy: W008 expects SECURE_SSL_REDIRECT=True. When TLS terminates at Nginx and
# SECURE_SSL_REDIRECT=False (redirect only at Nginx), silence W008. Optional extra codes: env CSV.
_silenced = [x.strip() for x in os.environ.get("DJANGO_SILENCED_SYSTEM_CHECKS", "").split(",") if x.strip()]
if not DEBUG and _TRUST_BEHIND_PROXY and not SECURE_SSL_REDIRECT and "security.W008" not in _silenced:
    _silenced.append("security.W008")
SILENCED_SYSTEM_CHECKS = _silenced

# Logging: request and security loggers; INFO in production, DEBUG in development
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{asctime} {levelname} {name} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "loggers": {
        "request": {
            "handlers": ["console"],
            "level": "DEBUG" if DEBUG else "INFO",
            "propagate": False,
        },
        "security": {
            "handlers": ["console"],
            "level": "DEBUG" if DEBUG else "WARNING",
            "propagate": False,
        },
    },
}
