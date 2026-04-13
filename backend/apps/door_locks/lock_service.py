"""
LockService: MQTT (paho-mqtt, TLS), retry with exponential backoff, HTTP fallback, Redis cache, generate code.
"""
import json
import logging
import time
import random
import string
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

MQTT_BROKER = getattr(settings, "MQTT_BROKER", "localhost")
MQTT_PORT = int(getattr(settings, "MQTT_PORT", 8883))
MQTT_USE_TLS = getattr(settings, "MQTT_USE_TLS", True)
MQTT_TOPIC_PREFIX = getattr(settings, "MQTT_TOPIC_PREFIX", "skyline/locks/").rstrip("/")
LOCK_HTTP_BASE_URL = getattr(settings, "LOCK_HTTP_BASE_URL", "http://localhost:8080/locks").rstrip("/")
LOCK_CACHE_TIMEOUT = int(getattr(settings, "LOCK_CACHE_TIMEOUT", 300))  # 5 min default
RETRY_ATTEMPTS = 3
TIMEOUT_SECONDS = 5


def _cache_key(room_id: str, suffix: str = "status") -> str:
    return f"door_lock:{room_id}:{suffix}"


def get_lock_by_room_id(room_id):
    """Resolve room by primary key (int or numeric string) and return its door_lock (DoorLock or None)."""
    from .models import DoorLock
    from apps.rooms.models import Room
    try:
        pk = int(str(room_id).strip())
        room = Room.objects.get(pk=pk)
    except (ValueError, TypeError, Room.DoesNotExist):
        return None
    try:
        return DoorLock.objects.select_related("room").get(room=room)
    except DoorLock.DoesNotExist:
        return None


def _publish_mqtt(topic_suffix: str, payload: dict) -> bool:
    """Publish to MQTT with TLS, retry and exponential backoff. Topic: skyline/locks/{room_id}/{command}."""
    try:
        import paho.mqtt.client as mqtt
        import ssl
    except ImportError:
        logger.warning("paho-mqtt not installed")
        return False
    topic = f"{MQTT_TOPIC_PREFIX}/{topic_suffix}"
    msg = json.dumps(payload)
    for attempt in range(RETRY_ATTEMPTS):
        try:
            client = mqtt.Client()
            if MQTT_USE_TLS:
                client.tls_set(tls_version=ssl.PROTOCOL_TLS_CLIENT)
            client.connect(MQTT_BROKER, MQTT_PORT, TIMEOUT_SECONDS)
            client.loop_start()
            result = client.publish(topic, msg, qos=1)
            result.wait_for_publish(timeout=TIMEOUT_SECONDS)
            client.loop_stop()
            client.disconnect()
            return True
        except Exception as e:
            logger.warning("MQTT attempt %s failed: %s", attempt + 1, e)
            if attempt < RETRY_ATTEMPTS - 1:
                time.sleep(2 ** attempt)
    return False


def _http_request(method: str, path: str, json_body: dict = None) -> tuple:
    """HTTP REST backup; returns (success, response_data)."""
    import urllib.request
    url = f"{LOCK_HTTP_BASE_URL}/{path.lstrip('/')}"
    data = None
    if json_body and method in ("POST", "PUT", "PATCH"):
        data = json.dumps(json_body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    if data:
        req.add_header("Content-Type", "application/json")
    for attempt in range(RETRY_ATTEMPTS):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
                body = resp.read().decode()
                return True, json.loads(body) if body else {}
        except Exception as e:
            logger.warning("HTTP attempt %s failed: %s", attempt + 1, e)
            if attempt < RETRY_ATTEMPTS - 1:
                time.sleep(2 ** attempt)
    return False, {"error": "HTTP backup failed"}


def lock_command(lock, action: str) -> tuple[bool, str]:
    """
    Send lock/unlock command. Topic: skyline/locks/{room_id}/unlock or .../lock.
    Returns (success, error_message).
    """
    room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
    topic_suffix = f"{room_id}/{action}"
    payload = {"action": action, "lock_serial": lock.lock_serial_number}
    if _publish_mqtt(topic_suffix, payload):
        cache.set(_cache_key(room_id), {"status": action, "lock_serial_number": lock.lock_serial_number}, LOCK_CACHE_TIMEOUT)
        return True, ""
    ok, data = _http_request("POST", f"{room_id}/{action}", payload)
    if ok:
        cache.set(_cache_key(room_id), data.get("data", data), LOCK_CACHE_TIMEOUT)
        return True, ""
    return False, data.get("error", "Command failed")


def get_status(lock, use_cache: bool = True) -> dict:
    """Get lock status; Redis cache TTL LOCK_CACHE_TIMEOUT (5 min)."""
    room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
    if use_cache:
        cached = cache.get(_cache_key(room_id))
        if cached is not None:
            return {"cached": True, **cached}
    payload = {"lock_serial": lock.lock_serial_number}
    _publish_mqtt(f"{room_id}/status/request", payload)
    ok, data = _http_request("GET", f"{room_id}/status")
    if ok and data:
        cache.set(_cache_key(room_id), data.get("data", data), LOCK_CACHE_TIMEOUT)
        return data.get("data", data)
    out = {
        "cached": False,
        "lock_serial_number": lock.lock_serial_number,
        "status": lock.status,
        "battery_level": lock.battery_level,
        "firmware_version": lock.firmware_version or "",
        "last_accessed": lock.last_accessed.isoformat() if lock.last_accessed else None,
        "is_locked": getattr(lock, "is_locked", True),
    }
    cache.set(_cache_key(room_id), out, LOCK_CACHE_TIMEOUT)
    return out


def register_card(lock, card_id: str) -> tuple[bool, str]:
    """Register new card via MQTT or HTTP."""
    room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
    payload = {"lock_serial": lock.lock_serial_number, "card_id": card_id}
    if _publish_mqtt(f"{room_id}/card/register", payload):
        return True, ""
    ok, data = _http_request("POST", f"{room_id}/card", payload)
    if ok:
        return True, ""
    return False, data.get("error", "Register failed")


def delete_card(lock, card_id: str) -> tuple[bool, str]:
    """Deactivate card via MQTT or HTTP."""
    room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
    payload = {"lock_serial": lock.lock_serial_number, "card_id": card_id}
    if _publish_mqtt(f"{room_id}/card/delete", payload):
        return True, ""
    ok, data = _http_request("DELETE", f"{room_id}/card/{card_id}")
    if ok:
        return True, ""
    return False, data.get("error", "Delete failed")


def generate_temp_code(lock, duration_minutes: int = 60) -> tuple[str, str]:
    """
    Generate temporary access code, store encrypted in lock, send to device via MQTT/HTTP.
    Returns (code, error_message). Empty error_message on success.
    """
    code = "".join(random.choices(string.digits, k=6))
    room_id = str(lock.room_id) if lock.room_id else str(lock.pk)
    payload = {"lock_serial": lock.lock_serial_number, "code": code, "duration_minutes": duration_minutes}
    if _publish_mqtt(f"{room_id}/code", payload):
        lock.access_code = code
        lock.save(update_fields=["access_code"])
        return code, ""
    ok, data = _http_request("POST", f"{room_id}/generate-code", {"code": code, "duration_minutes": duration_minutes})
    if ok:
        lock.access_code = code
        lock.save(update_fields=["access_code"])
        return code, ""
    return "", data.get("error", "Generate code failed")
