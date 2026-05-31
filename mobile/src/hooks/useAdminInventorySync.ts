/**
 * Optional admin inventory WebSocket listener.
 * Disabled by default: backend has no generic /ws/ endpoint; use React Query invalidation instead.
 * Set EXPO_PUBLIC_WS_ADMIN_INVENTORY=1 when a dedicated consumer exists (e.g. ws/notifications/).
 */
import { useCallback } from "react";
import { useWebSocket } from "./useWebSocket";

const ADMIN_INVENTORY_WS_ENABLED =
  process.env.EXPO_PUBLIC_WS_ADMIN_INVENTORY === "1" ||
  process.env.EXPO_PUBLIC_WS_ADMIN_INVENTORY === "true";

export function useAdminInventorySync(onChanged: () => void) {
  const onNotification = useCallback(
    (payload: unknown) => {
      const msg = payload as { event?: string; type?: string };
      if (msg?.event === "room_inventory_changed" || msg?.type === "room_inventory_changed") {
        onChanged();
      }
    },
    [onChanged]
  );

  useWebSocket({
    enabled: ADMIN_INVENTORY_WS_ENABLED,
    onNotification,
  });
}
