# Door locks app

Smart lock control: unlock/lock, status, card registration, and access logs. Integrates with lock hardware via MQTT and HTTP.

---

## Models

| Model | Description |
|-------|-------------|
| **DoorLock** | OneToOne `room`; `uuid`, `lock_serial_number`, `card_id` and `access_code` (stored encrypted via encryption.py), `status`, `battery_level`, `firmware_version`, timestamps. |
| **AccessLog** | `lock`, `user`, `access_method`, `success`, `error_message`, `ip_address`, timestamp. |

---

## API (prefix: `/api/locks/` or `/api/door-locks/`)

All endpoints use **room UUID** in path. Authenticated.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `<uuid:room_id>/unlock/` | Unlock room |
| POST | `<uuid:room_id>/lock/` | Lock room |
| GET | `<uuid:room_id>/status/` | Lock status (battery, firmware, etc.) |
| POST | `<uuid:room_id>/card/` | Register card (body: card_id, etc.) |
| DELETE | `<uuid:room_id>/card/<card_id>/` | Delete card |
| GET | `<uuid:room_id>/access-logs/` | List access logs for that lock |

---

## Key files

- **views.py** — LockUnlockView, LockLockView, LockStatusView, LockCardRegisterView, LockCardDeleteView, LockAccessLogsView.
- **lock_service.py** — LockService: MQTT (paho-mqtt) and HTTP fallback, Redis cache, retry and timeout.
- **encryption.py** — AES-256-GCM encrypt/decrypt for `card_id` and `access_code`.

Settings: `LOCK_ENCRYPTION_KEY`, `MQTT_BROKER`, `MQTT_PORT`, `MQTT_USE_TLS`, `MQTT_TOPIC_PREFIX`, `LOCK_HTTP_BASE_URL`, `LOCK_CACHE_TIMEOUT`.
