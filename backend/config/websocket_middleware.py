"""
WebSocket middleware: JWT auth, rate limiting (100 messages/minute), inactivity timeout (30 min).
Use with Django Channels; JWT from query string ?token=<access_token>.
"""
import time
import asyncio
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model

User = get_user_model()

WS_RATE_LIMIT = 100   # messages per minute per connection
WS_RATE_WINDOW = 60   # seconds
WS_INACTIVITY_TIMEOUT = 30 * 60  # 30 minutes (close connection)


def _get_user_from_jwt(token: str):
    if not token:
        return None
    try:
        from rest_framework_simplejwt.tokens import AccessToken
        from rest_framework_simplejwt.exceptions import InvalidToken
        access = AccessToken(token)
        user_id = access.get("user_id") if hasattr(access, "get") else access["user_id"]
        return User.objects.get(pk=user_id)
    except (InvalidToken, User.DoesNotExist, KeyError, TypeError):
        return None


def _parse_query_token(query_string: bytes) -> str | None:
    qs = (query_string or b"").decode("utf-8")
    for part in qs.split("&"):
        if part.startswith("token="):
            return part[6:].strip()
    return None


class JWTWebSocketAuthMiddleware:
    """Set scope['user'] from JWT in query string (?token=...)."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "websocket":
            await self.app(scope, receive, send)
            return
        token = _parse_query_token(scope.get("query_string", b""))
        user = await database_sync_to_async(_get_user_from_jwt)(token) if token else None
        scope["user"] = user
        await self.app(scope, receive, send)


class RateLimitWebSocketMiddleware:
    """Rate limit incoming messages from client: 100/minute per connection."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "websocket":
            await self.app(scope, receive, send)
            return
        scope["_ws_receive_count"] = 0
        scope["_ws_rate_window_start"] = time.monotonic()

        async def wrapped_receive():
            msg = await receive()
            if msg and msg.get("type") == "websocket.receive":
                now = time.monotonic()
                if now - scope["_ws_rate_window_start"] > WS_RATE_WINDOW:
                    scope["_ws_receive_count"] = 0
                    scope["_ws_rate_window_start"] = now
                scope["_ws_receive_count"] = scope.get("_ws_receive_count", 0) + 1
                if scope["_ws_receive_count"] > WS_RATE_LIMIT:
                    await send({"type": "websocket.close", "code": 4429})
                    return {"type": "websocket.disconnect"}
            return msg
        await self.app(scope, wrapped_receive, send)


class InactivityTimeoutMiddleware:
    """Close WebSocket after 30 minutes of no activity (any receive)."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "websocket":
            await self.app(scope, receive, send)
            return
        last_activity = [time.monotonic()]

        async def wrapped_receive():
            msg = await receive()
            if msg is not None:
                last_activity[0] = time.monotonic()
            return msg

        async def close_after_inactivity():
            while True:
                await asyncio.sleep(60)
                if time.monotonic() - last_activity[0] >= WS_INACTIVITY_TIMEOUT:
                    await send({"type": "websocket.close", "code": 4400})
                    return

        timeout_task = asyncio.create_task(close_after_inactivity())
        try:
            await self.app(scope, wrapped_receive, send)
        finally:
            timeout_task.cancel()
            try:
                await timeout_task
            except asyncio.CancelledError:
                pass
