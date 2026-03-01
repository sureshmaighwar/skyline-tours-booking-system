/**
 * WebSocket client for Skyline Tours real-time updates.
 * Use with React Native / mobile: connect with JWT, auto-reconnect, event handlers.
 * Re-export from shared for mobile app.
 */

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

export type WSEventType =
  | "booking_status_update"
  | "payment_status_update"
  | "room_availability_changed"
  | "lock_status_changed"
  | "lock_event"
  | "new_booking_notification";

export interface BookingStatusUpdatePayload {
  type: "booking_status_update";
  booking_id: string;
  booking_reference: string;
  booking_status: string;
  payment_status: string;
}

export interface PaymentStatusUpdatePayload {
  type: "payment_status_update";
  booking_id: string;
  booking_reference: string;
  payment_status: string;
}

export interface RoomAvailabilityChangedPayload {
  type: "room_availability_changed";
  room_id: string;
  available: boolean;
  reason?: string;
}

export interface LockStatusChangedPayload {
  type: "lock_status_changed";
  room_id: string;
  lock_id: string;
  is_locked: boolean;
  battery_level?: number | null;
}

export interface NewBookingNotificationPayload {
  type: "new_booking_notification";
  booking_id: string;
  booking_reference: string;
  room_number: string;
  check_in_date: string;
  check_out_date: string;
  total_price: string;
  created_at: string;
}

export type WSEventPayload =
  | BookingStatusUpdatePayload
  | PaymentStatusUpdatePayload
  | RoomAvailabilityChangedPayload
  | LockStatusChangedPayload
  | NewBookingNotificationPayload
  | Record<string, unknown>;

export interface SkylineWebSocketOptions {
  baseUrl: string;
  getToken: () => string | null;
  path?: string;
  maxReconnectAttempts?: number;
  initialReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  onStatusChange?: (status: ConnectionStatus) => void;
  onEvent?: (payload: WSEventPayload) => void;
  onBookingStatusUpdate?: (payload: BookingStatusUpdatePayload) => void;
  onPaymentStatusUpdate?: (payload: PaymentStatusUpdatePayload) => void;
  onRoomAvailabilityChanged?: (payload: RoomAvailabilityChangedPayload) => void;
  onLockStatusChanged?: (payload: LockStatusChangedPayload) => void;
  onNewBookingNotification?: (payload: NewBookingNotificationPayload) => void;
}

const DEFAULT_MAX_ATTEMPTS = 10;
const DEFAULT_INITIAL_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 60000;

export function createSkylineWebSocket(options: SkylineWebSocketOptions) {
  const {
    baseUrl,
    getToken,
    path = "/ws/bookings/",
    maxReconnectAttempts = DEFAULT_MAX_ATTEMPTS,
    initialReconnectDelayMs = DEFAULT_INITIAL_DELAY_MS,
    maxReconnectDelayMs = DEFAULT_MAX_DELAY_MS,
    onStatusChange,
    onEvent,
    onBookingStatusUpdate,
    onPaymentStatusUpdate,
    onRoomAvailabilityChanged,
    onLockStatusChanged,
    onNewBookingNotification,
  } = options;

  let ws: WebSocket | null = null;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  function getDelay(): number {
    const delay = initialReconnectDelayMs * Math.pow(2, reconnectAttempts);
    return Math.min(delay, maxReconnectDelayMs);
  }

  function setStatus(status: ConnectionStatus) {
    onStatusChange?.(status);
  }

  function connect() {
    if (closed) return;
    const token = getToken();
    const url = new URL(path, baseUrl.replace(/^http/, "ws"));
    if (token) url.searchParams.set("token", token);
    setStatus("connecting");
    try {
      ws = new WebSocket(url.toString());
    } catch (e) {
      setStatus("error");
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      reconnectAttempts = 0;
      setStatus("connected");
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as WSEventPayload;
        onEvent?.(payload);
        switch (payload.type) {
          case "booking_status_update":
            onBookingStatusUpdate?.(payload as BookingStatusUpdatePayload);
            break;
          case "payment_status_update":
            onPaymentStatusUpdate?.(payload as PaymentStatusUpdatePayload);
            break;
          case "room_availability_changed":
            onRoomAvailabilityChanged?.(payload as RoomAvailabilityChangedPayload);
            break;
          case "lock_status_changed":
            onLockStatusChanged?.(payload as LockStatusChangedPayload);
            break;
          case "new_booking_notification":
            onNewBookingNotification?.(payload as NewBookingNotificationPayload);
            break;
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      ws = null;
      setStatus("disconnected");
      if (!closed) scheduleReconnect();
    };

    ws.onerror = () => {
      setStatus("error");
    };
  }

  function scheduleReconnect() {
    if (closed || reconnectAttempts >= maxReconnectAttempts) return;
    reconnectTimer = setTimeout(() => {
      reconnectAttempts += 1;
      connect();
    }, getDelay());
  }

  function disconnect() {
    closed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      ws.close();
      ws = null;
    }
    setStatus("disconnected");
  }

  connect();
  return { connect, disconnect };
}

export type SkylineWebSocketInstance = ReturnType<typeof createSkylineWebSocket>;
