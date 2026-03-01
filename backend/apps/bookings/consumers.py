"""
WebSocket consumers for bookings: booking_status_update, payment_status_update.
Channel groups: user/{user_id}, bookings/{booking_id}.
"""
import json
from channels.generic.websocket import AsyncWebsocketConsumer


class BookingConsumer(AsyncWebsocketConsumer):
    """
    Connect to /ws/bookings/ or /ws/bookings/<booking_id>/.
    Joins user_{user_id}; if booking_id in path also joins bookings_{booking_id}.
    """

    async def connect(self):
        self.user = self.scope.get("user")
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return
        self.groups = [f"user_{self.user.pk}"]
        booking_id = self.scope.get("url_route", {}).get("kwargs", {}).get("booking_id")
        if booking_id:
            self.groups.append(f"bookings_{booking_id}")
        for g in self.groups:
            await self.channel_layer.group_add(g, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        for g in self.groups:
            await self.channel_layer.group_discard(g, self.channel_name)

    async def booking_status_update(self, event):
        payload = {
            "type": "booking_status_update",
            "booking_id": event.get("booking_id"),
            "booking_reference": event.get("booking_reference"),
            "booking_status": event.get("booking_status"),
            "payment_status": event.get("payment_status"),
        }
        await self.send(text_data=json.dumps(payload))

    async def payment_status_update(self, event):
        payload = {
            "type": "payment_status_update",
            "booking_id": event.get("booking_id"),
            "booking_reference": event.get("booking_reference"),
            "payment_status": event.get("payment_status"),
        }
        await self.send(text_data=json.dumps(payload))


class NotificationConsumer(AsyncWebsocketConsumer):
    """
    Connect to /ws/notifications/. Joins user_{user_id} and admin (if staff).
    Handles new_booking_notification for admin panel.
    """
    async def connect(self):
        self.user = self.scope.get("user")
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return
        self.groups = [f"user_{self.user.pk}"]
        if getattr(self.user, "is_staff", False):
            self.groups.append("admin")
        for g in self.groups:
            await self.channel_layer.group_add(g, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        for g in self.groups:
            await self.channel_layer.group_discard(g, self.channel_name)

    async def new_booking_notification(self, event):
        payload = {
            "type": "new_booking_notification",
            "booking_id": event.get("booking_id"),
            "booking_reference": event.get("booking_reference"),
            "room_number": event.get("room_number"),
            "check_in_date": event.get("check_in_date"),
            "check_out_date": event.get("check_out_date"),
            "total_price": event.get("total_price"),
            "created_at": event.get("created_at"),
        }
        await self.send(text_data=json.dumps(payload))
