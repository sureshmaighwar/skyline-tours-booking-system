/**
 * useWebSocket: connection management, auto-reconnect, event handlers.
 * Handlers are stored in refs so connect() stays stable across renders.
 */
import { useEffect, useRef, useState, useCallback } from "react";

const WS_URL = process.env.EXPO_PUBLIC_WS_URL ?? "ws://localhost:8000/ws";
const RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_DELAY_MS = 30000;
const MAX_RECONNECT_ATTEMPTS = 5;

export type WSConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

export interface UseWebSocketOptions {
  onAvailability?: (payload: unknown) => void;
  onLockStatus?: (payload: unknown) => void;
  onNotification?: (payload: unknown) => void;
  enabled?: boolean;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const { enabled = true } = options;

  const [status, setStatus] = useState<WSConnectionStatus>("disconnected");
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectDelayRef = useRef(RECONNECT_DELAY_MS);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enabledRef = useRef(enabled);
  const onAvailabilityRef = useRef(options.onAvailability);
  const onLockStatusRef = useRef(options.onLockStatus);
  const onNotificationRef = useRef(options.onNotification);

  enabledRef.current = enabled;
  onAvailabilityRef.current = options.onAvailability;
  onLockStatusRef.current = options.onLockStatus;
  onNotificationRef.current = options.onNotification;

  const connect = useCallback(() => {
    if (!enabledRef.current) return;

    setStatus("connecting");
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectDelayRef.current = RECONNECT_DELAY_MS;
      reconnectAttemptsRef.current = 0;
      setStatus("connected");
    };

    ws.onclose = () => {
      wsRef.current = null;
      setStatus("disconnected");
      if (!enabledRef.current) return;
      if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
        setStatus("error");
        return;
      }
      reconnectAttemptsRef.current += 1;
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
            onAvailabilityRef.current?.(payload);
            break;
          case "lock_status":
            onLockStatusRef.current?.(payload);
            break;
          case "notification":
            onNotificationRef.current?.(payload);
            break;
          default:
            break;
        }
      } catch {
        /* ignore parse errors */
      }
    };
  }, []);

  useEffect(() => {
    if (enabled) {
      reconnectAttemptsRef.current = 0;
      connect();
    } else {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      wsRef.current?.close();
      wsRef.current = null;
      setStatus("disconnected");
    }
    return () => {
      enabledRef.current = false;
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
