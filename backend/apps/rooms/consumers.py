"""
WebSocket consumer for room availability updates.
Channel group: rooms/{room_id}. Event: room_availability_changed.
"""
import json
from channels.generic.websocket import AsyncWebsocketConsumer


class RoomConsumer(AsyncWebsocketConsumer):
    """
    Connect to /ws/rooms/<room_id>/.
    Joins rooms_{room_id}. Receives room_availability_changed when booking confirmed/cancelled or room status changes.
    """

    async def connect(self):
        self.user = self.scope.get("user")
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return
        room_id = self.scope.get("url_route", {}).get("kwargs", {}).get("room_id")
        if not room_id:
            await self.close(code=4400)
            return
        self.room_group = f"rooms_{room_id}"
        await self.channel_layer.group_add(self.room_group, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group, self.channel_name)

    async def room_availability_changed(self, event):
        payload = {
            "type": "room_availability_changed",
            "room_id": event.get("room_id"),
            "available": event.get("available"),
            "reason": event.get("reason", ""),
        }
        await self.send(text_data=json.dumps(payload))
