"""
WebSocket consumer for door lock status and access events.
Channel groups: admin, user/{user_id}. Events: lock_status_changed, access_granted, access_denied.
JWT auth via query string ?token=<access_token>.
"""
import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model

User = get_user_model()


def _get_user_from_jwt(token: str):
    """Validate JWT and return user or None."""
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


class JWTQueryAuthMiddleware:
    """
    ASGI middleware: set scope['user'] from JWT in query string (?token=...).
    """
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "websocket":
            await self.app(scope, receive, send)
            return
        qs = scope.get("query_string", b"").decode("utf-8")
        token = None
        for part in qs.split("&"):
            if part.startswith("token="):
                token = part[6:].strip()
                break
        user = await database_sync_to_async(_get_user_from_jwt)(token) if token else None
        scope["user"] = user
        await self.app(scope, receive, send)


class LockStatusConsumer(AsyncWebsocketConsumer):
    """
    Consumer for lock events. Joins groups: user_{user_id}, admin (if staff).
    Receives lock_event from channel layer and sends JSON to client.
    """

    async def connect(self):
        self.user = self.scope.get("user")
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return
        self.user_id = self.user.pk
        self.room_groups = []
        # User-specific group
        self.room_groups.append(f"user_{self.user_id}")
        # Admin group for staff
        if getattr(self.user, "is_staff", False):
            self.room_groups.append("admin")
        for g in self.room_groups:
            await self.channel_layer.group_add(g, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        for g in self.room_groups:
            await self.channel_layer.group_discard(g, self.channel_name)

    async def lock_event(self, event):
        """Forward lock_event from channel layer to WebSocket."""
        payload = {
            "type": event.get("event", "lock_event"),
            "success": event.get("success"),
            "room_id": event.get("room_id"),
            "lock_id": event.get("lock_id"),
            "message": event.get("message", ""),
        }
        await self.send(text_data=json.dumps(payload))

    async def lock_status_changed(self, event):
        """Forward lock_status_changed to WebSocket."""
        payload = {
            "type": "lock_status_changed",
            "room_id": event.get("room_id"),
            "lock_id": event.get("lock_id"),
            "is_locked": event.get("is_locked"),
            "battery_level": event.get("battery_level"),
        }
        await self.send(text_data=json.dumps(payload))
