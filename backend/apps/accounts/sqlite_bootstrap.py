"""
Create public.user_types + public.users on SQLite when they are not created by
migrations (SeparateDatabaseAndState with empty database_operations).

django-allauth and accounts token tables expect AUTH_USER_MODEL rows to exist
during migrate; without this, account.0006_emailaddress_lower fails with
OperationalError: no such table: users.

Enabled only when settings.ENSURE_SQLITE_AUTH_TABLES is True (tests).
"""
from django.apps import apps as django_apps
from django.conf import settings
from django.db.backends.signals import connection_created


def ensure_auth_tables(sender, connection, **kwargs):
    if not getattr(settings, "ENSURE_SQLITE_AUTH_TABLES", False):
        return
    if connection.vendor != "sqlite":
        return
    try:
        with connection.cursor() as cursor:
            existing = set(connection.introspection.table_names(cursor))
    except Exception:
        return
    if "users" in existing:
        return
    UserType = django_apps.get_model("accounts", "UserType")
    User = django_apps.get_model("accounts", "User")
    try:
        with connection.schema_editor() as schema_editor:
            if "user_types" not in existing:
                schema_editor.create_model(UserType)
            schema_editor.create_model(User)
    except Exception:
        with connection.cursor() as cursor:
            if "users" in connection.introspection.table_names(cursor):
                return
        raise


def connect_sqlite_bootstrap():
    connection_created.connect(
        ensure_auth_tables,
        dispatch_uid="accounts.ensure_sqlite_auth_tables",
    )
