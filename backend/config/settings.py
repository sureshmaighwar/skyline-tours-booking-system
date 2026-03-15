"""
Django settings for Skyline Tours Room Booking System.
Django 5.x with PostgreSQL, Redis, CORS, and security.
"""

import os
from pathlib import Path

# Load .env from project root (skyline_booking/.env) if present
from dotenv import load_dotenv
BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent
load_dotenv(ROOT_DIR / ".env")

# Build paths

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY",
    "django-insecure-change-me-in-production-use-env",
)

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes")

ALLOWED_HOSTS = os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

# Application definition (accounts must be before auth for AUTH_USER_MODEL)
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.sites",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "apps.accounts",  # Before auth so accounts_user is created first
    "django.contrib.auth",
    # Third-party
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "allauth.socialaccount.providers.facebook",
    "channels",
    "django_celery_beat",
    "django_celery_results",
    # Local apps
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
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "config.middleware.JWTRequestUserMiddleware",
    "config.middleware.RateLimitMiddleware",
    "config.middleware.RoleContextMiddleware",
    "config.request_id_middleware.RequestIDMiddleware",
    "config.security_middleware.SecurityHeadersMiddleware",
    "config.logging_middleware.RequestLoggingMiddleware",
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

# Redis - cache and Celery broker (optional: set USE_LOCAL_CACHE=1 in .env to run without Redis)
_USE_LOCAL_CACHE = os.environ.get("USE_LOCAL_CACHE", "").lower() in ("1", "true", "yes")
if _USE_LOCAL_CACHE:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "skyline-default",
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django_redis.cache.RedisCache",
            "LOCATION": os.environ.get("REDIS_URL", "redis://localhost:6379/0"),
            "OPTIONS": {"CLIENT_CLASS": "django_redis.client.DefaultClient"},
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
}

# Django Channels - Redis as channel layer (use in-memory when USE_LOCAL_CACHE=1)
if _USE_LOCAL_CACHE:
    CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
    }
else:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [os.environ.get("REDIS_URL", "redis://localhost:6379/3").split("/")[0]]},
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

# Email (development: console; production: SendGrid)
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "bookings@skylinetours.com")
SERVER_EMAIL = os.environ.get("SERVER_EMAIL", "support@skylinetours.com")
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend",
)
if os.environ.get("SENDGRID_API_KEY"):
    EMAIL_BACKEND = "apps.emails.backends.SendGridBackend"
SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "")
EMAIL_ADMIN_BCC = os.environ.get("EMAIL_ADMIN_BCC", "").split(",") if os.environ.get("EMAIL_ADMIN_BCC") else []
CANCELLATION_POLICY_URL = os.environ.get("CANCELLATION_POLICY_URL", "")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:8081")
EMAIL_VERIFY_URL = os.environ.get("EMAIL_VERIFY_URL", f"{FRONTEND_URL}/verify-email")
PASSWORD_RESET_URL = os.environ.get("PASSWORD_RESET_URL", f"{FRONTEND_URL}/reset-password")
# Google OAuth (for POST /api/auth/google/)
GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")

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

# Default primary key field type
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Test database: use SQLite in memory when running tests (pytest or RUNNING_TESTS=1)
import sys
if os.environ.get("RUNNING_TESTS") == "1" or "pytest" in sys.argv:
    DATABASES["default"] = {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }

# Custom user - use accounts.User so migrations work (required when custom User exists)
AUTH_USER_MODEL = "accounts.User"

# JWT (simplejwt) - 15 min access, 7 day refresh; blacklist refresh on logout
from datetime import timedelta
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": False,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Email + password auth for API; ModelBackend for admin; allauth for OAuth (web)
AUTHENTICATION_BACKENDS = [
    "apps.accounts.backends.EmailAuthBackend",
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
        "anon": "100/15m",
        "user": "1000/15m",
        "auth_anon": "100/15m",
        "auth_user": "1000/15m",
        "password_reset": "5/m",
        "lock_control": "10/m",
    },
}

# CORS - allow frontend and mobile app (Expo, custom scheme)
CORS_ALLOWED_ORIGINS = os.environ.get(
    "CORS_ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081,exp://localhost,exp://127.0.0.1",
).split(",")
CORS_ALLOW_CREDENTIALS = True
# CSRF trusted origins (same as CORS for form submissions from frontend)
_csrf_origins = os.environ.get("CSRF_TRUSTED_ORIGINS", "").strip()
CSRF_TRUSTED_ORIGINS = _csrf_origins.split(",") if _csrf_origins else [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8081",
]
# Allow Expo and custom scheme (no origin for mobile deep links)
CORS_ALLOW_ALL_ORIGINS = os.environ.get("CORS_ALLOW_ALL_ORIGINS", "false").lower() in ("true", "1", "yes")
if not CORS_ALLOW_ALL_ORIGINS:
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r"^exp://.*",
        r"^skyline://.*",
        r"^http://localhost:\d+$",
        r"^http://127\.0\.0\.1:\d+$",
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
