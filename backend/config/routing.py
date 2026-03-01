"""
WebSocket URL routing for /ws/.
All paths under /ws/; JWT auth via ?token=<access_token>.
"""
from django.urls import path, re_path
from apps.door_locks.consumers import LockStatusConsumer
from apps.bookings.consumers import BookingConsumer
from apps.rooms.consumers import RoomConsumer
from apps.bookings.consumers import NotificationConsumer

websocket_urlpatterns = [
    path("ws/locks/", LockStatusConsumer.as_asgi()),
    path("ws/bookings/", BookingConsumer.as_asgi()),
    re_path(r"^ws/bookings/(?P<booking_id>[0-9a-f-]+)/$", BookingConsumer.as_asgi()),
    re_path(r"^ws/rooms/(?P<room_id>[0-9a-f-]+)/$", RoomConsumer.as_asgi()),
    path("ws/notifications/", NotificationConsumer.as_asgi()),
]
