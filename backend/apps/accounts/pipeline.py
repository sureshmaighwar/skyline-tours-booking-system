"""
python-social-auth pipeline — OAuth profile merge and defaults after user create/associate.
"""
import logging

from apps.accounts.models import AuthProvider, UserType

logger = logging.getLogger(__name__)


def save_extra_data(backend, user, response, details, *args, **kwargs):
    """
    Set auth_provider, default Customer role, and verified email after OAuth.
    """
    try:
        if backend.name == "google-oauth2":
            user.auth_provider = AuthProvider.GOOGLE.value
        elif backend.name == "facebook":
            user.auth_provider = AuthProvider.FACEBOOK.value
        else:
            return

        # Resolve by display label — DB seeds may use any id (not necessarily pk=4).
        customer_type, _ = UserType.objects.get_or_create(
            type="Customer",
            defaults={},
        )

        if not user.user_type_id:
            user.user_type = customer_type

        user.is_verified = True
        user.save(
            update_fields=[
                "auth_provider",
                "user_type_id",
                "is_verified",
            ]
        )
        logger.info(
            "oauth_user_updated email=%s backend=%s",
            getattr(user, "email", ""),
            backend.name,
        )
    except Exception as e:
        logger.exception("save_extra_data pipeline error: %s", e)
