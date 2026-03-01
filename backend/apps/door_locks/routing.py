"""
WebSocket URL routing for door locks.
"""
from django.urls import path
from . import consumers

websocket_urlpatterns = [
    path("ws/locks/", consumers.LockStatusConsumer.as_asgi()),
]
