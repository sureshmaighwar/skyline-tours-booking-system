"""
ASGI config for Skyline Tours Room Booking System.
Supports HTTP and WebSocket via Django Channels.
"""

import os
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# Initialize Django ASGI application early so shared state is available
# before importing routing that may need it
django_asgi_app = get_asgi_application()

# Import routing after Django is set up (for WebSocket support)
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator

from config.routing import websocket_urlpatterns
from config.websocket_middleware import (
    JWTWebSocketAuthMiddleware,
    RateLimitWebSocketMiddleware,
    InactivityTimeoutMiddleware,
)


def _wrap_websocket(app):
    return AllowedHostsOriginValidator(
        JWTWebSocketAuthMiddleware(
            RateLimitWebSocketMiddleware(
                InactivityTimeoutMiddleware(app),
            ),
        ),
    )


application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": _wrap_websocket(URLRouter(websocket_urlpatterns)),
})
