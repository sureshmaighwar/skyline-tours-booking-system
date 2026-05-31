"""Optional WebSocket broadcast when admin room inventory changes."""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

ADMIN_INVENTORY_GROUP = "admin_inventory"


def broadcast_admin_inventory_changed(reason: str = "update") -> None:
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            ADMIN_INVENTORY_GROUP,
            {"type": "room_inventory_changed", "reason": reason},
        )
    except Exception:
        logger.debug("admin inventory broadcast skipped", exc_info=True)
