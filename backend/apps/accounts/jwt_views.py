"""
JWT token refresh with strict rate limiting (anon scope).
Failed refreshes are logged to SystemHealthLog for monitoring (no extra 500s).
"""
import logging

from django.contrib.auth import get_user_model

from rest_framework import status
from rest_framework.exceptions import Throttled
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.views import TokenRefreshView as BaseTokenRefreshView

from apps.core.throttling import CacheResilientThrottleMixin

logger = logging.getLogger(__name__)


class TokenRefreshThrottle(CacheResilientThrottleMixin, AnonRateThrottle):
    """Uses ``REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['token_refresh']`` (same as other auth throttles)."""

    scope = "token_refresh"


def _log_token_refresh_failure(message: str) -> None:
    try:
        from apps.admin.models import SystemHealthLog
        from apps.admin.system_health import append_health_log

        append_health_log(
            subsystem=SystemHealthLog.Subsystem.AUTH,
            status=SystemHealthLog.HealthStatus.DEGRADED,
            severity=SystemHealthLog.Severity.WARNING,
            module="token_refresh",
            message="JWT refresh rejected (invalid or expired refresh token).",
            error_message=message[:2000],
        )
    except Exception:
        logger.debug("token refresh log skipped", exc_info=False)


class TokenRefreshView(BaseTokenRefreshView):
    throttle_classes = [TokenRefreshThrottle]

    def post(self, request, *args, **kwargs):
        User = get_user_model()
        try:
            return super().post(request, *args, **kwargs)
        except Throttled:
            raise
        except TokenError as e:
            _log_token_refresh_failure(str(e))
            return Response(
                {"detail": "Token is invalid or expired.", "code": "token_not_valid"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except User.DoesNotExist:
            # Stale refresh after DB reset or user row removed; same outcome as invalid token.
            logger.warning(
                "token_refresh_stale_user: user id in refresh token no longer exists"
            )
            _log_token_refresh_failure("User matching query does not exist.")
            return Response(
                {
                    "detail": "Token is invalid or expired.",
                    "code": "token_not_valid",
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except Exception as e:
            # Avoid 500 on refresh (bad tokens, blacklist DB, serializer edge cases).
            logger.exception("token_refresh_unexpected_error: %s", e)
            _log_token_refresh_failure(str(e))
            return Response(
                {
                    "detail": "Could not refresh session. Please sign in again.",
                    "code": "token_refresh_error",
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )
