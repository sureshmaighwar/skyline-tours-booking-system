/**
 * useWebSocket: connection management, auto-reconnect, event handlers.
 * Events: availability, lock status, notifications.
 */
import { useEffect, useRef, useState, useCallback } from "react";

const WS_URL = process.env.EXPO_PUBLIC_WS_URL ?? "ws://localhost:8000/ws";
const RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_DELAY_MS = 30000;

export type WSConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

export interface UseWebSocketOptions {
  onAvailability?: (payload: unknown) => void;
  onLockStatus?: (payload: unknown) => void;
  onNotification?: (payload: unknown) => void;
  enabled?: boolean;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const {
    onAvailability,
    onLockStatus,
    onNotification,
    enabled = true,
  } = options;

  const [status, setStatus] = useState<WSConnectionStatus>("disconnected");
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectDelayRef = useRef(RECONNECT_DELAY_MS);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (!enabled) return;

    setStatus("connecting");
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectDelayRef.current = RECONNECT_DELAY_MS;
      setStatus("connected");
    };

    ws.onclose = () => {
      wsRef.current = null;
      setStatus("disconnected");
      if (!enabled) return;
      reconnectTimeoutRef.current = setTimeout(() => {
        connect();
        reconnectDelayRef.current = Math.min(
          reconnectDelayRef.current * 2,
          MAX_RECONNECT_DELAY_MS
        );
      }, reconnectDelayRef.current);
    };

    ws.onerror = () => setStatus("error");

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as { type?: string; payload?: unknown };
        const { type, payload } = msg;
        switch (type) {
          case "availability":
            onAvailability?.(payload);
            break;
          case "lock_status":
            onLockStatus?.(payload);
            break;
          case "notification":
            onNotification?.(payload);
            break;
          default:
            break;
        }
      } catch {
        // ignore parse errors
      }
    };
  }, [enabled, onAvailability, onLockStatus, onNotification]);

  useEffect(() => {
    if (enabled) connect();
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      wsRef.current?.close();
      wsRef.current = null;
      setStatus("disconnected");
    };
  }, [enabled, connect]);

  const send = useCallback((data: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  return { status, send };
}
