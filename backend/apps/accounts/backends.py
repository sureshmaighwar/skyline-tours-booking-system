"""
Custom authentication backends - email/password and session for admin.
"""
from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend

User = get_user_model()


class EmailAuthBackend(ModelBackend):
    """
    Authenticate by email + password.
    Used for API login; Django admin still uses SessionAuthentication.
    """
    def authenticate(self, request, username=None, password=None, **kwargs):
        email = kwargs.get("email") or username
        if not email or not password:
            return None
        # Use filter().order_by() so we have a stable order when multiple users share the same email
        users = User.objects.filter(email__iexact=email).order_by("id")
        if not users.exists():
            return None
        for user in users:
            if user.check_password(password) and self.user_can_authenticate(user):
                return user
        return None
