from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.accounts"
    verbose_name = "Accounts"

    def ready(self):
        from django.conf import settings

        if getattr(settings, "ENSURE_SQLITE_AUTH_TABLES", False):
            from .sqlite_bootstrap import connect_sqlite_bootstrap

            connect_sqlite_bootstrap()
