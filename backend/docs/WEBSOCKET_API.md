# WebSocket API

Real-time updates for Skyline Tours (bookings, rooms, locks, admin notifications). All WebSocket endpoints require **JWT authentication** via query string.

## Base URL

- Development: `ws://localhost:8000`
- Production: `wss://your-api-domain.com`

Append the path and `?token=<access_token>`.

## Authentication

- Pass the **JWT access token** in the query string: `?token=<access_token>`.
- Use the same token as for REST API (e.g. from login or refresh).
- If the token is missing or invalid, the server closes the connection with code **4401**.

## Endpoints

| Path | Purpose |
|------|--------|
| `/ws/bookings/` | User's booking and payment updates |
| `/ws/bookings/<booking_id>/` | Updates for a specific booking (also joins user channel) |
| `/ws/rooms/<room_id>/` | Room availability changes for one room |
| `/ws/locks/` | Lock status and access events (user + admin if staff) |
| `/ws/notifications/` | General notifications; admin receives `new_booking_notification` |

## Channel groups

- **user_{user_id}** – User-specific events (booking/payment/lock/notifications).
- **bookings_{booking_id}** – Booking-specific events (connect to `/ws/bookings/<booking_id>/` to join).
- **rooms_{room_id}** – Room availability (connect to `/ws/rooms/<room_id>/` to join).
- **admin** – Admin-only events (staff connections to `/ws/locks/` or `/ws/notifications/` join this).
- **lock_{room_id}** – Lock events for a room (used by lock consumer).

## Event types and payloads

### booking_status_update

Sent when a booking’s status changes (e.g. confirmed, cancelled).

```json
{
  "type": "booking_status_update",
  "booking_id": "uuid",
  "booking_reference": "SKY-20250224-XXXX",
  "booking_status": "confirmed",
  "payment_status": "paid"
}
```

### payment_status_update

Sent when payment status changes (e.g. after successful payment).

```json
{
  "type": "payment_status_update",
  "booking_id": "uuid",
  "booking_reference": "SKY-20250224-XXXX",
  "payment_status": "paid"
}
```

### room_availability_changed

Sent when a room’s availability changes (booking confirmed/cancelled or room status updated).

```json
{
  "type": "room_availability_changed",
  "room_id": "uuid",
  "available": true,
  "reason": "booking_cancelled"
}
```

### lock_status_changed

Sent when a door lock state changes.

```json
{
  "type": "lock_status_changed",
  "room_id": "uuid",
  "lock_id": "uuid",
  "is_locked": true,
  "battery_level": 85
}
```

### lock_event (access_granted / access_denied)

Sent after a lock access attempt.

```json
{
  "type": "access_granted",
  "success": true,
  "room_id": "uuid",
  "lock_id": "uuid",
  "message": ""
}
```

### new_booking_notification

Sent to **admin** when a new booking is created.

```json
{
  "type": "new_booking_notification",
  "booking_id": "uuid",
  "booking_reference": "SKY-20250224-XXXX",
  "room_number": "101",
  "check_in_date": "2025-03-01",
  "check_out_date": "2025-03-03",
  "total_price": "299.00",
  "created_at": "2025-02-24T12:00:00Z"
}
```

## Security and limits

- **Rate limiting**: Max **100 messages per minute** from client; excess closes connection with code **4429**.
- **Inactivity**: Connection is closed after **30 minutes** with no received messages (code **4400**).
- **Origin**: Validated via `AllowedHostsOriginValidator` (use correct host in production).

## React Native / mobile connection example

Using the shared WebSocket client:

```ts
import { createSkylineWebSocket } from "@shared/store"; // or from shared/websocket

const ws = createSkylineWebSocket({
  baseUrl: "https://your-api.com",
  getToken: () => authStore.getState().token,
  path: "/ws/bookings/",
  onStatusChange: (status) => console.log("WS status:", status),
  onBookingStatusUpdate: (payload) => {
    // Refresh booking in UI
  },
  onPaymentStatusUpdate: (payload) => {
    // Update payment state
  },
});

// When leaving screen or logging out:
// ws.disconnect();
```

Manual connection with exponential backoff:

```ts
const connect = () => {
  const token = getAccessToken();
  const wsUrl = `wss://your-api.com/ws/bookings/?token=${token}`;
  const ws = new WebSocket(wsUrl);

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    switch (data.type) {
      case "booking_status_update":
        // handle
        break;
      case "payment_status_update":
        // handle
        break;
    }
  };

  ws.onclose = () => {
    // Exponential backoff reconnect
    setTimeout(connect, Math.min(1000 * 2 ** attempt, 60000));
  };
};
connect();
```

## When events are sent

| Event | Trigger |
|-------|--------|
| `booking_status_update` | Booking create/cancel/confirm (REST or Celery); Celery after confirmation email |
| `payment_status_update` | Payment confirmed; Celery after payment receipt email |
| `room_availability_changed` | Booking confirmed or cancelled; room status changed (admin) |
| `lock_status_changed` | Lock/unlock command success (door_locks API) |
| `lock_event` (access_granted/denied) | Any lock access attempt (door_locks API) |
| `new_booking_notification` | New booking created (REST create booking) |
