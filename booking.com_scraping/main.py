import asyncio
import base64
import concurrent.futures
import csv
import email
import imaplib
import json
import multiprocessing
import os
import random
import re
import shutil
import sqlite3
import smtplib
import sys
import tempfile
import time
import traceback
from datetime import datetime, timezone
from email.message import EmailMessage
from email.header import decode_header
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse

import requests
from bs4 import BeautifulSoup
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from dotenv import load_dotenv

try:
    import win32crypt  # type: ignore[import-untyped]
except ImportError:
    win32crypt = None  # Linux/Docker: use BOOKING_COOKIE_HEADER or browser_cookie3

from generate_refresh_token import request_refresh_token_interactive


load_dotenv()


def _prime_playwright_worker_event_loop() -> None:
    """Ensure Playwright's asyncio loop can spawn the Node driver (Windows: use Proactor)."""
    if sys.platform == "win32":
        try:
            asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
            loop = asyncio.ProactorEventLoop()
        except Exception:
            try:
                loop = asyncio.new_event_loop()
            except Exception:
                return
        try:
            asyncio.set_event_loop(loop)
        except Exception:
            pass
        return
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
    except Exception:
        pass


def _playwright_extranet_process_entry(loop_kwargs: dict[str, Any]) -> dict[str, Any]:
    """Picklable entry for ProcessPoolExecutor (Windows spawn: Playwright on process main thread)."""
    _prime_playwright_worker_event_loop()
    _run_extranet_booking_refresh_loop(**loop_kwargs)
    return {
        "bookings_by_res_id": loop_kwargs["bookings_by_res_id"],
        "saved_reservations": loop_kwargs["saved_reservations"],
        "processed_message_keys_to_add": loop_kwargs["processed_message_keys_to_add"],
    }


def _merge_extranet_process_result(
    bookings_by_res_id: dict[str, dict[str, Any]],
    saved_reservations: list[dict[str, Any]],
    processed_message_keys_to_add: set[str],
    out: dict[str, Any],
) -> None:
    bookings_by_res_id.clear()
    bookings_by_res_id.update(out["bookings_by_res_id"])
    saved_reservations.clear()
    saved_reservations.extend(out["saved_reservations"])
    processed_message_keys_to_add.clear()
    processed_message_keys_to_add.update(out["processed_message_keys_to_add"])


IMAP_HOST = os.getenv("IMAP_HOST", "imap.gmail.com")
IMAP_PORT = int(os.getenv("IMAP_PORT", "993"))
EMAIL_USER = os.getenv("EMAIL_USER", "")
MAILBOX = os.getenv("MAILBOX", "INBOX")
MAILBOXES = os.getenv("MAILBOXES", "").strip()
SEARCH_FROM = os.getenv("SEARCH_FROM", "booking.com")
MAX_EMAILS = int(os.getenv("MAX_EMAILS", "100"))
SLEEP_SECONDS = float(os.getenv("SLEEP_SECONDS", "10"))
SLEEP_RANDOM_MIN_SECONDS = float(os.getenv("SLEEP_RANDOM_MIN_SECONDS", "0"))
SLEEP_RANDOM_MAX_SECONDS = float(os.getenv("SLEEP_RANDOM_MAX_SECONDS", "0"))
BOOKING_COOKIE_HEADER = os.getenv("BOOKING_COOKIE_HEADER", "")
BOOKING_USER_AGENT = os.getenv(
    "BOOKING_USER_AGENT",
    (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36"
    ),
)
BOOKING_FETCH_MODE = os.getenv("BOOKING_FETCH_MODE", "requests").strip().lower()
# Docker/Linux image ships Playwright Chromium, not Google Chrome. "playwright" was used in old .env examples.
if BOOKING_FETCH_MODE in ("playwright", "pw"):
    BOOKING_FETCH_MODE = "browser"
BOOKING_HEADLESS = os.getenv("BOOKING_HEADLESS", "0").strip() == "1"
# Empty = use Playwright-bundled Chromium. "chrome" / "msedge" need that browser installed (host only).
BOOKING_BROWSER_CHANNEL = os.getenv("BOOKING_BROWSER_CHANNEL", "").strip().lower()
if BOOKING_BROWSER_CHANNEL in ("edge", "microsoft-edge"):
    BOOKING_BROWSER_CHANNEL = "msedge"
# Docker image only has Playwright Chromium; host .env often still sets chrome (valid on Windows desktop).
if BOOKING_BROWSER_CHANNEL == "chrome" and Path("/.dockerenv").is_file() and not Path("/opt/google/chrome/chrome").is_file():
    print(
        "BOOKING_BROWSER_CHANNEL=chrome ignored in Docker (no Google Chrome at /opt/google/chrome); "
        "using Playwright bundled Chromium.",
        flush=True,
    )
    BOOKING_BROWSER_CHANNEL = ""
BOOKING_BROWSER_TIMEOUT_MS = int(os.getenv("BOOKING_BROWSER_TIMEOUT_MS", "60000"))
BOOKING_BROWSER_WAIT_SECONDS = int(os.getenv("BOOKING_BROWSER_WAIT_SECONDS", "30"))


def _compute_booking_login_wait_seconds() -> int:
    """Cap absurd values; Docker headless cannot do interactive login — fail fast with a clear log line."""
    raw = int(os.getenv("BOOKING_LOGIN_WAIT_SECONDS", "900"))
    if raw > 604800:
        print(
            f"BOOKING_LOGIN_WAIT_SECONDS={raw} is unreasonably large; using 900 instead.",
            flush=True,
        )
        raw = 900
    capped = min(raw, 7200)
    if Path("/.dockerenv").is_file() and BOOKING_HEADLESS:
        docker_cap = int(os.getenv("BOOKING_DOCKER_HEADLESS_LOGIN_WAIT_SECONDS", "180"))
        if capped > docker_cap:
            print(
                f"In Docker headless, interactive Booking login is not possible; "
                f"login wait capped from {capped}s to {docker_cap}s. "
                "Set BOOKING_COOKIE_HEADER from a browser logged into admin.booking.com, or run the scraper on the host.",
                flush=True,
            )
            capped = docker_cap
    return max(1, capped)


BOOKING_LOGIN_WAIT_SECONDS = _compute_booking_login_wait_seconds()


def _challenge_clearance_wait_seconds() -> int:
    """Headless cannot solve WAF/2FA in a window — cap wait so the run can move on."""
    raw = int(os.getenv("BOOKING_CHALLENGE_WAIT_SECONDS", "0"))
    if raw > 0:
        return max(1, min(raw, 7200))
    if BOOKING_HEADLESS:
        return max(30, int(os.getenv("BOOKING_HEADLESS_CHALLENGE_WAIT_SECONDS", "120")))
    return BOOKING_LOGIN_WAIT_SECONDS


ALERT_EMAIL_TO = os.getenv("ALERT_EMAIL_TO", "ahmedyasser200421@gmail.com")
BOOKING_COOKIE_SOURCE = os.getenv("BOOKING_COOKIE_SOURCE", "auto").lower()
BOOKING_COOKIE_BROWSER = os.getenv("BOOKING_COOKIE_BROWSER", "brave").lower()
BOOKING_COOKIE_DOMAIN = os.getenv("BOOKING_COOKIE_DOMAIN", ".booking.com")
BOOKING_COOKIE_PROFILE = os.getenv("BOOKING_COOKIE_PROFILE", "").strip()
REFRESH_EXISTING_MESSAGES = os.getenv("REFRESH_EXISTING_MESSAGES", "0").strip() == "1"
ONLY_EVENTS_AFTER_ACTIVATION = os.getenv("ONLY_EVENTS_AFTER_ACTIVATION", "1").strip() == "1"
RESET_ACTIVATION_STATE = os.getenv("RESET_ACTIVATION_STATE", "0").strip() == "1"
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL = os.getenv("PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL", "1").strip() == "1"
SEND_EMAIL_ON_RESERVATION_SAVE = os.getenv("SEND_EMAIL_ON_RESERVATION_SAVE", "1").strip() == "1"
API_ENDPOINT_URL = os.getenv("API_ENDPOINT_URL", "").strip()
API_BEARER_TOKEN = os.getenv("API_BEARER_TOKEN", "").strip()
API_KEY_HEADER = os.getenv("API_KEY_HEADER", "").strip()
API_KEY_VALUE = os.getenv("API_KEY_VALUE", "").strip()
API_TIMEOUT_SECONDS = int(os.getenv("API_TIMEOUT_SECONDS", "30"))
API_SEND_FAILED_RECORDS = os.getenv("API_SEND_FAILED_RECORDS", "1").strip() == "1"
# When true: do not POST to Stayline / website API; only local files + formatted report (see BOOKING_SCRAPED_REPORT_FILE).
BOOKING_STANDALONE = os.getenv("BOOKING_STANDALONE", "0").strip() == "1"
# When 0 (default): never rewrite BOOKING_COOKIE_HEADER in .env from the browser (avoids constant churn).
BOOKING_PERSIST_COOKIE_HEADER_TO_ENV = (
    os.getenv("BOOKING_PERSIST_COOKIE_HEADER_TO_ENV", "0").strip() == "1"
)
# When 1: no login/challenge/cookie/reservation-saved/bot-failure emails (quiet scrape runs).
BOOKING_SUPPRESS_ALERT_EMAILS = os.getenv("BOOKING_SUPPRESS_ALERT_EMAILS", "0").strip() == "1"
# When 1 and API configured: POST each successfully scraped row immediately with reconcile=false (safe partial sync).
BOOKING_PUSH_EACH_RESERVATION = os.getenv("BOOKING_PUSH_EACH_RESERVATION", "0").strip() == "1"
# When 0: do not re-queue rows that still have reservation_fetch_error (faster runs; only new email events refresh).
BOOKING_REQUEUE_FAILED_FETCHES = os.getenv("BOOKING_REQUEUE_FAILED_FETCHES", "1").strip() == "1"
BOOKING_CHECKPOINT_PRINTS = os.getenv("BOOKING_CHECKPOINT_PRINTS", "0").strip() == "1"
RUN_FOREVER = os.getenv("RUN_FOREVER", "0").strip() == "1"
POLL_INTERVAL_SECONDS = float(os.getenv("POLL_INTERVAL_SECONDS", "300"))
ERROR_RETRY_SECONDS = float(os.getenv("ERROR_RETRY_SECONDS", "300"))
SEND_EMAIL_ON_BOT_FAILURE = os.getenv("SEND_EMAIL_ON_BOT_FAILURE", "1").strip() == "1"
BOT_FAILURE_ALERT_REPEAT = os.getenv("BOT_FAILURE_ALERT_REPEAT", "0").strip() == "1"

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "")
GOOGLE_REFRESH_TOKEN = os.getenv("GOOGLE_REFRESH_TOKEN", "")

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"
OUTPUT_DIR = Path(os.getenv("OUTPUT_DIR", str(BASE_DIR / "output"))).expanduser().resolve()
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
BOOKING_BROWSER_PROFILE_DIR = os.getenv(
    "BOOKING_BROWSER_PROFILE_DIR",
    str(BASE_DIR / ".booking_browser_profile"),
).strip()

JSON_FILE = OUTPUT_DIR / "booking_links.json"
CSV_FILE = OUTPUT_DIR / "booking_links.csv"
STATE_FILE = OUTPUT_DIR / "bookings_state.json"
PROCESSED_MESSAGES_FILE = OUTPUT_DIR / "processed_messages.json"
ACTIVATION_STATE_FILE = OUTPUT_DIR / "activation_state.json"
LAST_SAVED_EMAIL_STATE_FILE = OUTPUT_DIR / "last_saved_reservation_email.json"
SENT_NOTIFICATIONS_FILE = OUTPUT_DIR / "sent_notifications.json"
RUNNER_STATUS_FILE = OUTPUT_DIR / "runner_status.json"
_scraped_report_name = (
    os.getenv("BOOKING_SCRAPED_REPORT_FILE", "scraped_reservations_report.json").strip()
    or "scraped_reservations_report.json"
)
# Keep under OUTPUT_DIR only (basename) so paths cannot escape the output folder.
SCRAPED_RESERVATIONS_REPORT_FILE = (OUTPUT_DIR / Path(_scraped_report_name).name).resolve()
BOOKING_RESERVATION_PREFIX = (
    "https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/booking.html?res_id"
)
CSV_COLUMNS = [
    "record_key",
    "observed_at",
    "imap_id",
    "message_id",
    "date",
    "from",
    "subject",
    "top_link",
    "all_links_count",
    "reservation_id",
    "booking_number",
    "reservation_status",
    "property_name",
    "guest_name",
    "guest_email",
    "guest_phone",
    "guest_country_code",
    "guest_country",
    "booker_name",
    "book_date",
    "checkin",
    "checkout",
    "length_of_stay",
    "adults",
    "children",
    "preferred_language",
    "room_name",
    "meal_plan",
    "total_price_formatted",
    "commission_original_formatted",
    "plus_payment_formatted",
    "reservation_fetch_error",
    "guest_phone_fetch_error",
    "all_links",
    "plain_preview",
]


def decode_mime_words(text):
    if not text:
        return ""
    parts = decode_header(text)
    decoded = []
    for part, encoding in parts:
        if isinstance(part, bytes):
            decoded.append(part.decode(encoding or "utf-8", errors="replace"))
        else:
            decoded.append(part)
    return "".join(decoded)


def clean_text(text: str) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def get_booking_sleep_seconds() -> float:
    if SLEEP_RANDOM_MAX_SECONDS > 0:
        low = max(0.0, SLEEP_RANDOM_MIN_SECONDS)
        high = max(low, SLEEP_RANDOM_MAX_SECONDS)
        return random.uniform(low, high)
    return max(0.0, SLEEP_SECONDS)


def extract_urls_from_text(text: str):
    if not text:
        return []
    url_pattern = r'https?://[^\s<>"\']+'
    return re.findall(url_pattern, text)


def extract_urls_from_html(html: str):
    if not html:
        return []

    soup = BeautifulSoup(html, "html.parser")
    urls = []

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if href:
            urls.append(href)

    visible_text = soup.get_text(" ", strip=True)
    urls.extend(extract_urls_from_text(visible_text))
    return urls


def normalize_url(url: str) -> str:
    if not url:
        return ""
    return url.strip().rstrip(").,;>'\"")


def extract_reservation_id(url: str) -> str:
    try:
        parsed = urlparse(url)
        query = parse_qs(parsed.query)
        return clean_text((query.get("res_id") or [""])[0])
    except Exception:
        return ""


def is_booking_link(url: str) -> bool:
    try:
        normalized = normalize_url(url)
        return normalized.startswith(BOOKING_RESERVATION_PREFIX)
    except Exception:
        return False


def get_best_reservation_links(all_urls):
    seen = set()
    filtered = []

    for raw in all_urls:
        url = normalize_url(raw)
        if not url:
            continue
        if not is_booking_link(url):
            continue
        if url in seen:
            continue
        seen.add(url)
        filtered.append(url)

    def rank(u):
        return 0

    filtered.sort(key=rank)
    return filtered


def classify_booking_event(subject: str) -> str:
    lowered = clean_text(subject).lower()
    if (
        "cancelled booking" in lowered
        or "cancelled reservation" in lowered
        or "canceled booking" in lowered
        or "canceled reservation" in lowered
    ):
        return "cancelled"
    if (
        "modified booking" in lowered
        or "modified reservation" in lowered
        or "changed booking" in lowered
        or "changed reservation" in lowered
    ):
        return "modified"
    return "upsert"


def parse_cookie_header(cookie_header: str) -> dict[str, str]:
    cookies = {}
    for part in cookie_header.split(";"):
        if "=" not in part:
            continue
        name, value = part.split("=", 1)
        name = name.strip()
        value = value.strip()
        if name:
            cookies[name] = value
    return cookies


def cookie_header_looks_usable(cookie_header: str) -> bool:
    cookies = parse_cookie_header(cookie_header)
    if not cookies:
        return False

    useful_cookie_names = {
        "bkng",
        "bkng_sso_auth",
        "bkng_sso_ses",
        "bkng_sso_session",
        "aws-waf-token",
    }
    return any(name in cookies for name in useful_cookie_names)


def is_latin1_safe(value: str) -> bool:
    try:
        value.encode("latin-1")
        return True
    except UnicodeEncodeError:
        return False


def filter_http_safe_cookies(cookies: dict[str, str]) -> dict[str, str]:
    filtered = {}
    for name, value in cookies.items():
        if not value:
            continue
        if not is_latin1_safe(name) or not is_latin1_safe(value):
            continue
        filtered[name] = value
    return filtered


def cookie_header_is_http_safe(cookie_header: str) -> bool:
    if not cookie_header.strip():
        return False
    return is_latin1_safe(cookie_header)


def build_cookie_header(cookies: dict[str, str]) -> str:
    parts = []
    for name, value in cookies.items():
        if not name or value is None:
            continue
        parts.append(f"{name}={value}")
    return "; ".join(parts)


def build_playwright_cookies_from_header(cookie_header: str) -> list[dict[str, Any]]:
    cookies = []
    for name, value in parse_cookie_header(cookie_header).items():
        cookies.append(
            {
                "name": name,
                "value": value,
                "domain": BOOKING_COOKIE_DOMAIN,
                "path": "/",
                "secure": True,
            }
        )
    return cookies


def get_chromium_user_data_dir(browser_name: str) -> Path | None:
    local_app_data = Path(os.environ.get("LOCALAPPDATA", ""))
    browser_map = {
        "brave": local_app_data / "BraveSoftware" / "Brave-Browser" / "User Data",
        "chrome": local_app_data / "Google" / "Chrome" / "User Data",
        "edge": local_app_data / "Microsoft" / "Edge" / "User Data",
    }
    user_data_dir = browser_map.get(browser_name)
    if user_data_dir and user_data_dir.exists():
        return user_data_dir
    return None


def get_chromium_master_key(user_data_dir: Path) -> bytes:
    if win32crypt is None:
        raise RuntimeError(
            "Decrypting Chrome Local State requires Windows (pywin32). "
            "In Docker/Linux set BOOKING_COOKIE_HEADER (or rely on browser_cookie3 if a profile is mounted)."
        )
    local_state_path = user_data_dir / "Local State"
    local_state = json.loads(local_state_path.read_text(encoding="utf-8"))
    encrypted_key_b64 = local_state["os_crypt"]["encrypted_key"]
    encrypted_key = base64.b64decode(encrypted_key_b64)
    if encrypted_key.startswith(b"DPAPI"):
        encrypted_key = encrypted_key[5:]
    return win32crypt.CryptUnprotectData(encrypted_key, None, None, None, 0)[1]


def decrypt_chromium_cookie(encrypted_value: bytes, master_key: bytes) -> str:
    if not encrypted_value:
        return ""

    if encrypted_value.startswith((b"v10", b"v11")):
        nonce = encrypted_value[3:15]
        ciphertext = encrypted_value[15:]
        decrypted = AESGCM(master_key).decrypt(nonce, ciphertext, None)
        return decrypted.decode("utf-8", errors="replace")

    if win32crypt is None:
        return encrypted_value.decode("utf-8", errors="replace")
    try:
        return win32crypt.CryptUnprotectData(encrypted_value, None, None, None, 0)[1].decode(
            "utf-8",
            errors="replace",
        )
    except Exception:
        return encrypted_value.decode("utf-8", errors="replace")


def iter_chromium_profiles(user_data_dir: Path):
    preferred = []
    if BOOKING_COOKIE_PROFILE:
        preferred.append(user_data_dir / BOOKING_COOKIE_PROFILE)
    preferred.append(user_data_dir / "Default")
    preferred.extend(sorted(user_data_dir.glob("Profile *")))

    seen = set()
    for profile in preferred:
        key = str(profile)
        if key in seen:
            continue
        seen.add(key)
        if profile.exists() and profile.is_dir():
            yield profile


def load_booking_cookies_from_chromium(browser_name: str) -> tuple[dict[str, str], str]:
    user_data_dir = get_chromium_user_data_dir(browser_name)
    if not user_data_dir:
        return {}, ""

    try:
        master_key = get_chromium_master_key(user_data_dir)
    except Exception:
        return {}, ""

    for profile_dir in iter_chromium_profiles(user_data_dir):
        cookie_db = profile_dir / "Network" / "Cookies"
        if not cookie_db.exists():
            continue

        temp_copy = Path(tempfile.gettempdir()) / f"booking_scrap_{browser_name}_{profile_dir.name}_Cookies.db"
        try:
            shutil.copy2(cookie_db, temp_copy)
            conn = sqlite3.connect(str(temp_copy))
            cur = conn.cursor()
            cur.execute(
                """
                SELECT host_key, name, value, encrypted_value
                FROM cookies
                WHERE host_key LIKE ?
                """,
                (f"%{BOOKING_COOKIE_DOMAIN.lstrip('.')}%",),
            )
            rows = cur.fetchall()
            conn.close()
        except Exception:
            try:
                conn.close()
            except Exception:
                pass
            rows = []
        finally:
            try:
                temp_copy.unlink(missing_ok=True)
            except Exception:
                pass

        cookies = {}
        for host_key, name, value, encrypted_value in rows:
            cookie_value = value or decrypt_chromium_cookie(encrypted_value, master_key)
            if cookie_value:
                cookies[name] = cookie_value

        if cookies:
            return cookies, f"{browser_name}:{profile_dir.name}"

    return {}, ""


def load_booking_cookies_from_browser() -> tuple[dict[str, str], str]:
    browser_order = [BOOKING_COOKIE_BROWSER]
    for fallback in ["brave", "chrome", "edge", "firefox"]:
        if fallback not in browser_order:
            browser_order.append(fallback)

    for browser_name in browser_order:
        if browser_name in {"brave", "chrome", "edge"}:
            cookies, source = load_booking_cookies_from_chromium(browser_name)
            if cookies:
                return cookies, source

    try:
        import browser_cookie3
    except ImportError:
        return {}, ""

    browser_loaders = {
        "brave": getattr(browser_cookie3, "brave", None),
        "chrome": getattr(browser_cookie3, "chrome", None),
        "edge": getattr(browser_cookie3, "edge", None),
        "firefox": getattr(browser_cookie3, "firefox", None),
    }

    for browser_name in browser_order:
        loader = browser_loaders.get(browser_name)
        if loader is None:
            continue
        try:
            cookie_jar = loader(domain_name=BOOKING_COOKIE_DOMAIN)
        except Exception:
            continue

        cookies = {
            cookie.name: cookie.value
            for cookie in cookie_jar
            if cookie.value and "booking" in cookie.domain.lower()
        }
        if cookies:
            return cookies, f"{browser_name}:browser_cookie3"

    return {}, ""


def get_booking_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": BOOKING_USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Cache-Control": "no-cache",
            "Pragma": "no-cache",
        }
    )

    manual_cookie_usable = cookie_header_looks_usable(BOOKING_COOKIE_HEADER)
    if BOOKING_COOKIE_SOURCE in {"auto", "header", "manual"} and manual_cookie_usable:
        if cookie_header_is_http_safe(BOOKING_COOKIE_HEADER):
            session.headers["Cookie"] = BOOKING_COOKIE_HEADER.strip()
            print("Loaded Booking cookies from raw BOOKING_COOKIE_HEADER in .env.")
            return session

        parsed_cookies = filter_http_safe_cookies(parse_cookie_header(BOOKING_COOKIE_HEADER))
        if parsed_cookies:
            session.cookies.update(parsed_cookies)
            print("Loaded Booking cookies from parsed BOOKING_COOKIE_HEADER in .env.")
            return session

    browser_cookies = {}
    browser_name = ""
    if BOOKING_COOKIE_SOURCE in {"auto", "browser"}:
        browser_cookies, browser_name = load_booking_cookies_from_browser()

    if browser_cookies:
        browser_cookies = filter_http_safe_cookies(browser_cookies)
        session.cookies.update(browser_cookies)
        print(f"Loaded Booking cookies automatically from {browser_name}.")
        return session

    if BOOKING_COOKIE_SOURCE == "browser":
        raise ValueError(
            "Could not load Booking cookies automatically from the browser. "
            f"Tried preferred browser '{BOOKING_COOKIE_BROWSER}' and common fallbacks. "
            "Also, BOOKING_COOKIE_HEADER in .env does not look like a real Booking cookie string. "
            "Either log in to Booking in a supported browser and keep BOOKING_COOKIE_SOURCE=browser, "
            "or set BOOKING_COOKIE_SOURCE=auto and paste a valid full Booking Cookie header into BOOKING_COOKIE_HEADER."
        )

    raise ValueError(
        "Could not load Booking cookies automatically from the browser, and BOOKING_COOKIE_HEADER "
        "in .env does not look like a valid Booking cookie string."
    )


class BookingBrowserSession:
    def __init__(self, session: requests.Session, access_token: str):
        self.session = session
        self.access_token = access_token
        self.playwright = None
        self.context = None
        self.page = None
        self.challenge_prompted = False
        self.login_alert_sent = False
        self.challenge_alert_sent = False

    def start(self):
        if self.page is not None:
            return

        try:
            from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise RuntimeError(
                "Playwright is not installed. Run `pip install -r requirements.txt` and "
                "`python -m playwright install chromium`."
            ) from exc

        self._timeout_error = PlaywrightTimeoutError
        self.playwright = sync_playwright().start()

        launch_kwargs: dict[str, Any] = {"headless": BOOKING_HEADLESS}
        # Only set channel when non-empty (e.g. chrome/msedge on a host with that browser installed).
        # Docker: leave unset so Chromium from `playwright install chromium` is used.
        if BOOKING_BROWSER_CHANNEL:
            launch_kwargs["channel"] = BOOKING_BROWSER_CHANNEL

        self.context = self.playwright.chromium.launch_persistent_context(
            user_data_dir=BOOKING_BROWSER_PROFILE_DIR,
            user_agent=BOOKING_USER_AGENT,
            locale="en-US",
            **launch_kwargs,
        )

        existing_pages = self.context.pages
        self.page = existing_pages[0] if existing_pages else self.context.new_page()

        # Always inject BOOKING_COOKIE_HEADER when set. A persistent profile (e.g. Docker volume
        # `.booking_browser_profile`) often already has *stale* booking.com cookies from older runs.
        # The old logic skipped `add_cookies` whenever any booking.com cookie existed, so fresh
        # `.env` values were never applied — extranet kept showing login while requests.Session
        # had the new header. See: merge/update by cookie name + domain.
        if cookie_header_looks_usable(BOOKING_COOKIE_HEADER) and cookie_header_is_http_safe(
            BOOKING_COOKIE_HEADER
        ):
            cookies = build_playwright_cookies_from_header(BOOKING_COOKIE_HEADER)
            if cookies:
                self.context.add_cookies(cookies)
                print(
                    f"Applied {len(cookies)} cookies from BOOKING_COOKIE_HEADER to Playwright context.",
                    flush=True,
                )

        print(
            "Opened Booking browser session "
            f"(mode={BOOKING_FETCH_MODE}, headless={'1' if BOOKING_HEADLESS else '0'}, "
            f"profile={BOOKING_BROWSER_PROFILE_DIR})."
        )

    def sync_cookies_to_requests(self):
        global BOOKING_COOKIE_HEADER
        if self.context is None:
            return

        booking_cookies = {}
        for cookie in self.context.cookies():
            domain = str(cookie.get("domain", "")).lower()
            if "booking.com" not in domain:
                continue
            name = str(cookie.get("name", "")).strip()
            value = str(cookie.get("value", ""))
            if not name or not value:
                continue
            booking_cookies[name] = value

        if not booking_cookies:
            return

        cookie_header = build_cookie_header(booking_cookies)
        if cookie_header_is_http_safe(cookie_header):
            self.session.headers["Cookie"] = cookie_header
            if BOOKING_PERSIST_COOKIE_HEADER_TO_ENV:
                persist_booking_cookie_header(cookie_header)
            else:
                os.environ["BOOKING_COOKIE_HEADER"] = cookie_header
                BOOKING_COOKIE_HEADER = cookie_header

        self.session.cookies.clear()
        for name, value in booking_cookies.items():
            if is_latin1_safe(name) and is_latin1_safe(value):
                self.session.cookies.set(name, value)

    def get_page_content_safely(self, timeout_seconds: float = 10) -> str:
        deadline = time.time() + max(1, timeout_seconds)
        last_error = None

        while time.time() < deadline:
            try:
                return self.page.content()
            except Exception as exc:
                last_error = exc
                message = str(exc).lower()
                if "navigating" not in message and "changing the content" not in message:
                    raise
                try:
                    self.page.wait_for_load_state("domcontentloaded", timeout=2000)
                except self._timeout_error:
                    pass
                self.page.wait_for_timeout(500)

        if last_error is not None:
            print(f"Could not read page content while Booking was navigating: {last_error}")
        return ""

    def wait_for_login(self, reservation_url: str):
        if not self.login_alert_sent:
            _docker = Path("/.dockerenv").is_file() and BOOKING_HEADLESS
            if _docker:
                how_to_fix = (
                    "This job runs in Docker (headless). There is no browser window on your PC to log into.\n\n"
                    "Fix: log in to admin.booking.com in Chrome/Edge on your machine, copy the Cookie request header "
                    "(DevTools → Network → a request to admin.booking.com → Request Headers → cookie), "
                    "paste into BOOKING_COOKIE_HEADER in booking.com_scraping/.env, and recreate the container.\n\n"
                    "Alternatively run booking.com_scraping on the host with BOOKING_HEADLESS=0 so you can sign in once."
                )
            else:
                how_to_fix = (
                    "The browser window is open on the machine. After you log in there, the scraper will continue automatically."
                )
            details = (
                "The Booking scraper opened a Booking login page and is waiting for you to sign in.\n\n"
                f"Reservation URL: {reservation_url}\n"
                f"Browser profile: {BOOKING_BROWSER_PROFILE_DIR}\n\n"
                + how_to_fix
            )
            try:
                send_booking_alert(
                    self.access_token,
                    "Booking scraper alert: Login required",
                    details,
                )
                print(f"Login alert email sent to {ALERT_EMAIL_TO}")
            except Exception as exc:
                print(f"Could not send login alert email: {exc}")
            self.login_alert_sent = True

        print(
            "Booking login page detected. "
            + (
                "Waiting (Docker headless: only a fresh BOOKING_COOKIE_HEADER can fix this)..."
                if Path("/.dockerenv").is_file() and BOOKING_HEADLESS
                else "Waiting for you to finish logging in..."
            )
        )

        deadline = time.time() + max(1, BOOKING_LOGIN_WAIT_SECONDS)
        while time.time() < deadline:
            try:
                self.page.wait_for_load_state("networkidle", timeout=2000)
            except self._timeout_error:
                pass

            current_html = self.get_page_content_safely()
            current_url = self.page.url
            if looks_like_booking_reservation_page(current_html):
                self.sync_cookies_to_requests()
                print("Booking login completed in the browser window.")
                return
            self.page.wait_for_timeout(2000)

        _docker = Path("/.dockerenv").is_file() and BOOKING_HEADLESS
        raise BookingCookieExpiredError(
            "Booking login page still open after wait. In Docker headless, update BOOKING_COOKIE_HEADER "
            "from admin.booking.com (logged in) or run the scraper on the host."
            if _docker
            else (
                "Booking login page is still open after waiting. "
                "Complete the login in the browser window and run the scraper again."
            )
        )

    def wait_for_challenge_clearance(self, reservation_url: str):
        if not self.challenge_alert_sent:
            current_url = self.page.url if self.page is not None else ""
            _docker = Path("/.dockerenv").is_file() and BOOKING_HEADLESS
            if _docker:
                tail = (
                    "Docker headless cannot complete interactive checks. Use BOOKING_COOKIE_HEADER from a browser "
                    "session already logged into admin.booking.com, or run the scraper on the host with BOOKING_HEADLESS=0."
                )
            else:
                tail = (
                    "The browser window is open on the machine. After you complete the verification there, "
                    "the scraper will continue automatically."
                )
            details = (
                "The Booking scraper opened a Booking verification / 2FA page and is waiting for you.\n\n"
                f"Reservation URL: {reservation_url}\n"
                f"Current Booking URL: {current_url}\n"
                f"Browser profile: {BOOKING_BROWSER_PROFILE_DIR}\n\n"
                + tail
            )
            try:
                send_booking_alert(
                    self.access_token,
                    "Booking scraper alert: Login or verification required",
                    details,
                )
                print(f"Login/verification alert email sent to {ALERT_EMAIL_TO}")
                self.challenge_alert_sent = True
            except Exception as exc:
                print(f"Could not send login/verification alert email: {exc}")

        print(
            "Booking verification/challenge page detected in the browser window. "
            "Waiting for you to clear it..."
        )

        deadline = time.time() + max(1, BOOKING_LOGIN_WAIT_SECONDS)
        while time.time() < deadline:
            try:
                self.page.wait_for_load_state("networkidle", timeout=2000)
            except self._timeout_error:
                pass

            current_html = self.get_page_content_safely()
            current_url = self.page.url

            if looks_like_booking_reservation_page(current_html):
                self.sync_cookies_to_requests()
                print("Booking verification cleared in the browser window.")
                return

            if looks_like_booking_login_screen(current_url, current_html):
                self.wait_for_login(reservation_url)
                current_html = self.get_page_content_safely()
                if looks_like_booking_reservation_page(current_html):
                    self.sync_cookies_to_requests()
                    return

            self.page.wait_for_timeout(2000)

        raise BookingSessionChallengeError(
            "Booking verification page is still open after waiting. "
            "Complete it in the browser window and run the scraper again."
        )

    def fetch_html(self, reservation_url: str) -> str:
        self.start()
        for attempt in range(3):
            try:
                self.page.goto(
                    reservation_url,
                    wait_until="domcontentloaded",
                    timeout=BOOKING_BROWSER_TIMEOUT_MS,
                )
                break
            except Exception as exc:
                msg = str(exc).lower()
                if attempt < 2 and (
                    "interrupted" in msg
                    or "another navigation" in msg
                    or "navigation" in msg and "abort" in msg
                ):
                    print(
                        f"page.goto interrupted; retrying ({attempt + 1}/2) after short wait...",
                        flush=True,
                    )
                    time.sleep(1.5)
                    continue
                raise

        deadline = time.time() + max(1, BOOKING_BROWSER_WAIT_SECONDS)
        last_html = ""
        last_url = self.page.url

        while time.time() < deadline:
            try:
                self.page.wait_for_load_state("networkidle", timeout=2000)
            except self._timeout_error:
                pass

            last_html = self.get_page_content_safely()
            last_url = self.page.url

            if looks_like_booking_reservation_page(last_html):
                self.sync_cookies_to_requests()
                return last_html

            if looks_like_booking_login_screen(last_url, last_html):
                self.wait_for_login(reservation_url)
                last_html = self.get_page_content_safely()
                last_url = self.page.url
                if looks_like_booking_reservation_page(last_html):
                    self.sync_cookies_to_requests()
                    return last_html

            if looks_like_booking_waf_challenge(last_html) or is_booking_auth_assurance_url(last_url):
                if not self.challenge_prompted:
                    print(
                        "Booking opened a verification page in the browser window. "
                        "Complete it there if prompted."
                    )
                    self.challenge_prompted = True
                self.wait_for_challenge_clearance(reservation_url)
                last_html = self.get_page_content_safely()
                last_url = self.page.url
                if looks_like_booking_reservation_page(last_html):
                    self.sync_cookies_to_requests()
                    return last_html

            self.page.wait_for_timeout(2000)

        self.sync_cookies_to_requests()

        if is_booking_auth_assurance_url(last_url):
            raise BookingSessionChallengeError(
                f"Booking requires auth assurance while opening {reservation_url}. Final URL: {last_url}"
            )

        if looks_like_booking_waf_challenge(last_html):
            raise BookingSessionChallengeError(
                f"Booking returned an AWS WAF browser-verification challenge for {reservation_url}."
            )

        return last_html

    def close(self):
        try:
            if self.page is not None:
                self.page.close()
        except Exception:
            pass
        try:
            if self.context is not None:
                self.context.close()
        except Exception:
            pass
        try:
            if self.playwright is not None:
                self.playwright.stop()
        except Exception:
            pass
        self.page = None
        self.context = None
        self.playwright = None


def set_env_value(key: str, value: str):
    lines = []
    if ENV_FILE.exists():
        lines = ENV_FILE.read_text(encoding="utf-8").splitlines()

    updated = False
    new_lines = []
    for line in lines:
        if line.startswith(f"{key}="):
            new_lines.append(f"{key}={value}")
            updated = True
        else:
            new_lines.append(line)

    if not updated:
        if new_lines and new_lines[-1].strip():
            new_lines.append("")
        new_lines.append(f"{key}={value}")

    ENV_FILE.write_text("\n".join(new_lines).rstrip() + "\n", encoding="utf-8")


def persist_booking_cookie_header(cookie_header: str):
    global BOOKING_COOKIE_HEADER

    normalized = cookie_header.strip()
    if not normalized or not cookie_header_looks_usable(normalized):
        return
    if BOOKING_COOKIE_HEADER.strip() == normalized:
        return

    set_env_value("BOOKING_COOKIE_HEADER", normalized)
    BOOKING_COOKIE_HEADER = normalized
    os.environ["BOOKING_COOKIE_HEADER"] = normalized
    print("Saved refreshed BOOKING_COOKIE_HEADER to .env.")


def ensure_google_refresh_token() -> str:
    global GOOGLE_REFRESH_TOKEN

    if GOOGLE_REFRESH_TOKEN and GOOGLE_REFRESH_TOKEN.strip() != "your_refresh_token":
        return GOOGLE_REFRESH_TOKEN

    print("GOOGLE_REFRESH_TOKEN missing. Starting one-time Google consent flow...")
    refresh_token = request_refresh_token_interactive()
    set_env_value("GOOGLE_REFRESH_TOKEN", refresh_token)
    GOOGLE_REFRESH_TOKEN = refresh_token
    os.environ["GOOGLE_REFRESH_TOKEN"] = refresh_token
    print("Saved GOOGLE_REFRESH_TOKEN to .env automatically.")
    return refresh_token


class BookingCookieExpiredError(RuntimeError):
    pass


class BookingSessionChallengeError(RuntimeError):
    pass


def extract_golem_initial_state(html: str) -> dict[str, Any]:
    soup = BeautifulSoup(html, "html.parser")
    script_text = next(
        (script.get_text() for script in soup.find_all("script") if "window.__GOLEM__" in script.get_text()),
        None,
    )
    if not script_text:
        raise RuntimeError("Could not find Booking reservation data blob in the HTML.")

    match = re.search(r'window\.__GOLEM__\s*=\s*(".*?")\s*$', script_text, re.DOTALL)
    if not match:
        raise RuntimeError("Could not extract the Booking reservation JSON payload.")

    golem_json_string = json.loads(match.group(1))
    golem_payload = json.loads(golem_json_string)
    initial_state = golem_payload.get("initialState")

    if not isinstance(initial_state, dict):
        raise RuntimeError("Booking reservation payload is missing initialState.")

    return initial_state


def extract_booking_csrf_token(html: str) -> str:
    match = re.search(r"var token\s*=\s*'([^']+)'", html)
    return match.group(1) if match else ""


def extract_booking_req_info(html: str) -> str:
    match = re.search(r'<div style="display: none;" id="req_info">(.*?)<', html, re.DOTALL)
    return clean_text(match.group(1)) if match else ""


def extract_booking_pageview_id(html: str) -> str:
    patterns = [
        r'"pageview_id"\s*:\s*"([^"]+)"',
        r"pageview_id\s*=\s*'([^']+)'",
        r"pageview_id\s*=\s*\"([^\"]+)\"",
    ]
    for pattern in patterns:
        match = re.search(pattern, html)
        if match:
            return match.group(1)
    return ""


def is_booking_login_page(response: requests.Response) -> bool:
    if looks_like_booking_reservation_page(response.text):
        return False

    final_host = urlparse(response.url).netloc.lower()
    final_path = urlparse(response.url).path.lower()
    text = response.text.lower()
    soup = BeautifulSoup(response.text, "html.parser")
    page_title = clean_text(soup.title.get_text(" ", strip=True)).lower() if soup.title else ""
    has_password_input = bool(soup.find("input", {"type": "password"}))
    has_login_form = bool(
        soup.find("form")
        and (
            soup.find("input", {"type": "password"})
            or soup.find("input", {"name": re.compile(r"(email|login|username)", re.IGNORECASE)})
        )
    )

    login_hosts = {
        "account.booking.com",
        "secure.booking.com",
    }
    login_path_markers = (
        "/sign-in",
        "/login",
        "/authenticate",
        "/verify",
        "/identity",
    )
    title_markers = (
        "sign in",
        "log in",
        "verification",
        "two-step",
    )

    if final_host in login_hosts and (has_password_input or has_login_form):
        return True

    if any(marker in final_path for marker in login_path_markers) and (has_password_input or has_login_form):
        return True

    if any(marker in page_title for marker in title_markers) and (has_password_input or has_login_form):
        return True

    return False


def looks_like_booking_reservation_page(html: str) -> bool:
    text = html.lower()
    reservation_markers = [
        "window.__golem__",
        "reservation details",
        "res-main-reservation-details-wrapper",
        "res-print-one-pager",
        # Newer extranet shells may omit older markers but still embed booking identity:
        '"bookingnumber"',
        '"booking_number"',
        "booking number:",
    ]
    return any(marker in text for marker in reservation_markers)


def looks_like_booking_waf_challenge(html: str) -> bool:
    text = html.lower()
    # Avoid overly generic strings (e.g. JSON "context") that appear on real reservation pages.
    challenge_markers = [
        "window.awswafcookiedomainlist",
        "window.gokuprops",
        "aws waf",
    ]
    return any(marker in text for marker in challenge_markers)


def is_booking_auth_assurance_url(page_url: str) -> bool:
    parsed = urlparse(page_url)
    return parsed.netloc.lower() == "account.booking.com" and "/auth-assurance" in parsed.path.lower()


def looks_like_booking_login_screen(page_url: str, html: str) -> bool:
    final_host = urlparse(page_url).netloc.lower()
    final_path = urlparse(page_url).path.lower()
    soup = BeautifulSoup(html, "html.parser")
    page_title = clean_text(soup.title.get_text(" ", strip=True)).lower() if soup.title else ""
    has_password_input = bool(soup.find("input", {"type": "password"}))
    has_email_input = bool(
        soup.find("input", {"name": re.compile(r"(email|login|username)", re.IGNORECASE)})
    )

    login_hosts = {
        "account.booking.com",
        "secure.booking.com",
    }
    login_path_markers = (
        "/sign-in",
        "/login",
        "/authenticate",
        "/verify",
        "/identity",
    )
    title_markers = (
        "sign in",
        "log in",
        "verification",
        "two-step",
    )

    if final_host in login_hosts and (has_password_input or has_email_input):
        return True
    if any(marker in final_path for marker in login_path_markers) and (has_password_input or has_email_input):
        return True
    if any(marker in page_title for marker in title_markers) and (has_password_input or has_email_input):
        return True
    return False


def send_booking_alert(access_token: str, subject: str, details: str):
    if BOOKING_SUPPRESS_ALERT_EMAILS:
        return
    if not EMAIL_USER:
        raise ValueError("EMAIL_USER is required to send Booking alert emails.")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = EMAIL_USER
    msg["To"] = ALERT_EMAIL_TO
    msg.set_content(details)

    auth_string = f"user={EMAIL_USER}\x01auth=Bearer {access_token}\x01\x01"

    with smtplib.SMTP("smtp.gmail.com", 587, timeout=30) as smtp:
        smtp.ehlo()
        smtp.starttls()
        smtp.ehlo()
        code, response = smtp.docmd(
            "AUTH",
            "XOAUTH2 " + base64.b64encode(auth_string.encode("utf-8")).decode("ascii"),
        )
        if code != 235:
            raise RuntimeError(f"SMTP XOAUTH2 authentication failed: {code} {response!r}")
        smtp.send_message(msg)


def send_cookie_expired_alert(access_token: str, details: str):
    send_booking_alert(
        access_token,
        "Booking scraper alert: Booking cookie expired",
        "The Booking scraper detected an expired or invalid Booking session cookie.\n\n"
        f"{details}\n\n"
        "Update BOOKING_COOKIE_HEADER in the .env file and run the scraper again.",
    )


def send_bot_failure_alert(exc: Exception, traceback_text: str, last_error_key: str | None) -> str | None:
    if BOOKING_SUPPRESS_ALERT_EMAILS:
        return last_error_key
    if not SEND_EMAIL_ON_BOT_FAILURE:
        return last_error_key

    error_key = f"{type(exc).__name__}:{str(exc)}"
    if not BOT_FAILURE_ALERT_REPEAT and error_key == last_error_key:
        return last_error_key

    details = (
        "The Booking scraper failed unexpectedly in 24/7 watcher mode.\n\n"
        f"Time: {datetime.now(timezone.utc).isoformat()}\n"
        f"Error type: {type(exc).__name__}\n"
        f"Error: {exc}\n\n"
        f"Traceback:\n{traceback_text}\n\n"
        f"The bot will retry in {ERROR_RETRY_SECONDS:.0f} seconds."
    )

    try:
        send_booking_alert(
            get_access_token(),
            "Booking scraper alert: Bot failed",
            details,
        )
        print(f"Bot failure alert email sent to {ALERT_EMAIL_TO}")
        return error_key
    except Exception as mail_exc:
        print(f"Could not send bot failure alert email: {mail_exc}")
        return last_error_key


def build_meal_plan(room_reservation: dict[str, Any]) -> str:
    meals = room_reservation.get("meals") or {}
    included_types = meals.get("includedTypes") or []

    if meals.get("isAllInclusiveRoomRate"):
        return "all_inclusive"
    if meals.get("isBreakfastOnly"):
        return "breakfast_included"
    if included_types:
        return ", ".join(str(item) for item in included_types if item)
    return ""


def walk_values(value: Any):
    if isinstance(value, dict):
        for nested in value.values():
            yield from walk_values(nested)
    elif isinstance(value, list):
        for nested in value:
            yield from walk_values(nested)
    else:
        yield value


def is_email(value: str) -> bool:
    return bool(re.fullmatch(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", value, re.IGNORECASE))


def normalize_phone(value: str) -> str:
    phone = re.sub(r"\s+", " ", value).strip()
    phone = re.sub(r"[^\d+().\-\s]", "", phone)
    return phone.strip(" .-()")


def is_phone(value: str) -> bool:
    normalized = normalize_phone(value)
    digit_count = sum(ch.isdigit() for ch in normalized)
    return digit_count >= 7 and bool(re.fullmatch(r"\+?[\d().\-\s]+", normalized))


def walk_keyed_values(value: Any, path: str = "root"):
    if isinstance(value, dict):
        for key, nested in value.items():
            next_path = f"{path}.{key}"
            yield key, next_path, nested
            yield from walk_keyed_values(nested, next_path)
    elif isinstance(value, list):
        for index, nested in enumerate(value):
            next_path = f"{path}[{index}]"
            yield from walk_keyed_values(nested, next_path)


def extract_contact_details(state: dict[str, Any], html: str) -> dict[str, Any]:
    emails = []
    phones = []
    seen_emails = set()
    seen_phones = set()

    contact_tokens = ("email", "mail", "phone", "tel", "contact")

    for key, path, value in walk_keyed_values(state):
        lowered = f"{key} {path}".lower()
        if not any(token in lowered for token in contact_tokens):
            continue
        if not isinstance(value, str):
            continue

        candidate = value.strip()
        if is_email(candidate) and candidate.lower() not in seen_emails:
            seen_emails.add(candidate.lower())
            emails.append(candidate)
        elif is_phone(candidate):
            normalized = normalize_phone(candidate)
            if normalized not in seen_phones:
                seen_phones.add(normalized)
                phones.append(normalized)

    soup = BeautifulSoup(html, "html.parser")
    for anchor in soup.find_all("a", href=True):
        href = anchor["href"].strip()
        if href.lower().startswith("mailto:"):
            candidate = href.split(":", 1)[1].split("?", 1)[0].strip()
            if is_email(candidate) and candidate.lower() not in seen_emails:
                seen_emails.add(candidate.lower())
                emails.append(candidate)
        elif href.lower().startswith("tel:"):
            candidate = href.split(":", 1)[1].split("?", 1)[0].strip()
            if is_phone(candidate):
                normalized = normalize_phone(candidate)
                if normalized not in seen_phones:
                    seen_phones.add(normalized)
                    phones.append(normalized)

    return {
        "guest_email": emails[0] if emails else "",
        "guest_phone": phones[0] if phones else "",
        "guest_emails": emails,
        "guest_phones": phones,
    }


def fetch_guest_phone_number(
    session: requests.Session,
    reservation_url: str,
    html: str,
    state: dict[str, Any],
) -> str:
    booking_number = state.get("bookingNumber") or state.get("reservationId")
    context = state.get("context") or {}
    parsed = urlparse(reservation_url)
    page_query = parse_qs(parsed.query)

    csrf_token = extract_booking_csrf_token(html)
    req_info = extract_booking_req_info(html)
    pageview_id = extract_booking_pageview_id(html)

    if not booking_number or not context.get("hotel_account_id") or not context.get("ses") or not context.get("hotel_id"):
        return ""

    query = {
        "bn": str(booking_number),
        "auth_assurance_token": "",
        "hotel_account_id": str(context.get("hotel_account_id", "")),
        "ses": str(context.get("ses", "")),
        "lang": str(context.get("lang", "")),
        "hotel_id": str(context.get("hotel_id", "")),
    }
    endpoint = (
        "https://admin.booking.com/fresa/extranet/security/booking_phone_number?"
        + urlencode(query)
    )

    headers = {
        "Accept": "application/json, text/plain, */*",
        "Origin": "https://admin.booking.com",
        "Referer": reservation_url,
    }
    if csrf_token:
        headers["x-booking-csrf"] = csrf_token
    if req_info:
        headers["x-booking-info"] = req_info
    lang_header = page_query.get("lang", [""])[0]
    if lang_header:
        headers["x-booking-language-code"] = lang_header
    if pageview_id:
        headers["x-booking-pageview-id"] = pageview_id

    response = session.post(endpoint, headers=headers, timeout=30)
    response.raise_for_status()

    payload = {}
    try:
        payload = response.json()
    except ValueError:
        pass

    if isinstance(payload, dict):
        phone_value = ((payload.get("data") or {}).get("phone", ""))
        if isinstance(phone_value, str) and is_phone(phone_value):
            return normalize_phone(phone_value)

        for key, path, value in walk_keyed_values(payload):
            lowered = f"{key} {path}".lower()
            if "phone" not in lowered:
                continue
            if isinstance(value, str) and is_phone(value):
                return normalize_phone(value)

    return ""


def extract_booking_reservation_data(html: str, reservation_url: str) -> dict[str, Any]:
    state = extract_golem_initial_state(html)
    guest_details = state.get("guestDetails") or {}
    occupancy = state.get("occupancy") or {}
    price = state.get("price") or {}
    commission = state.get("commission") or {}
    preferred_language = state.get("preferredLanguage") or {}
    payment = state.get("payment") or {}
    room_reservations = state.get("roomReservations") or []
    first_room = room_reservations[0] if room_reservations else {}
    room_info = first_room.get("room") or {}
    room_total_price = first_room.get("totalPrice") or {}
    contact_details = extract_contact_details(state, html)

    charges = []
    for charge in first_room.get("charges") or []:
        charges.append(
            {
                "name": charge.get("name", ""),
                "amount_flat": charge.get("amountFlat"),
                "currency": charge.get("currencycode", ""),
                "excluded": bool(charge.get("excluded")),
                "conditional": bool(charge.get("isConditional")),
            }
        )

    return {
        "reservation_page_url": reservation_url,
        "reservation_id": state.get("reservationId", ""),
        "booking_number": state.get("bookingNumber", ""),
        "reservation_status": state.get("reservationStatus", ""),
        "property_name": state.get("propertyName", ""),
        "guest_name": guest_details.get("name", ""),
        "guest_email": contact_details.get("guest_email", ""),
        "guest_phone": contact_details.get("guest_phone", ""),
        "guest_emails": contact_details.get("guest_emails", []),
        "guest_phones": contact_details.get("guest_phones", []),
        "guest_country_code": (guest_details.get("address") or {}).get("countryCode", ""),
        "guest_country": (guest_details.get("address") or {}).get("country", ""),
        "guest_is_verified": bool(guest_details.get("isGuestVerified")),
        "can_show_phone_link": bool(guest_details.get("canShowPhoneLink")),
        "booker_name": state.get("bookerName", ""),
        "book_date": state.get("bookDate", ""),
        "checkin": state.get("checkin", ""),
        "checkout": state.get("checkout", ""),
        "length_of_stay": state.get("lengthOfStay", ""),
        "adults": occupancy.get("adults", ""),
        "children": occupancy.get("children", ""),
        "children_ages": occupancy.get("childrenAges", []),
        "preferred_language_code": preferred_language.get("code", ""),
        "preferred_language": preferred_language.get("language", ""),
        "total_price_amount": price.get("amount"),
        "total_price_currency": price.get("currency", ""),
        "total_price_formatted": price.get("formatted", ""),
        "room_total_price_amount": room_total_price.get("amount"),
        "room_total_price_currency": room_total_price.get("currency", ""),
        "room_total_price_formatted": room_total_price.get("formatted", ""),
        "commission_original_amount": ((commission.get("original") or {}).get("amount")),
        "commission_original_currency": ((commission.get("original") or {}).get("currency", "")),
        "commission_original_formatted": ((commission.get("original") or {}).get("formatted", "")),
        "commissionable_amount": ((commission.get("commissionable") or {}).get("amount")),
        "commissionable_currency": ((commission.get("commissionable") or {}).get("currency", "")),
        "commissionable_formatted": ((commission.get("commissionable") or {}).get("formatted", "")),
        "plus_payment_amount": ((commission.get("plusPayment") or {}).get("amount")),
        "plus_payment_currency": ((commission.get("plusPayment") or {}).get("currency", "")),
        "plus_payment_formatted": ((commission.get("plusPayment") or {}).get("formatted", "")),
        "room_name": room_info.get("name", ""),
        "meal_plan": build_meal_plan(first_room),
        "is_paid_online": bool(payment.get("isPaidOnline")),
        "is_paid_online_exclusive": bool(payment.get("isPaidOnlineExclusive")),
        "is_payout_bank_transfer": bool(payment.get("isPayoutBankTransfer")),
        "charges": charges,
        "raw_room_reservations": room_reservations,
    }


def fetch_booking_reservation_details(
    session: requests.Session,
    reservation_url: str,
    browser_session: BookingBrowserSession | None = None,
) -> dict[str, Any]:
    html = ""
    if browser_session is not None:
        html = browser_session.fetch_html(reservation_url)
    else:
        response = session.get(reservation_url, timeout=30, allow_redirects=True)

        final_path = urlparse(response.url).path.lower()
        final_host = urlparse(response.url).netloc.lower()
        if is_booking_auth_assurance_url(response.url):
            raise BookingSessionChallengeError(
                f"Booking requires auth assurance while opening {reservation_url}. Final URL: {response.url}"
            )

        if looks_like_booking_waf_challenge(response.text):
            raise BookingSessionChallengeError(
                f"Booking returned an AWS WAF browser-verification challenge for {reservation_url}."
            )

        if response.status_code in {401, 403} and (
            final_host == "account.booking.com" or "/oauth2/authorize" in final_path
        ):
            raise BookingCookieExpiredError(
                f"Booking redirected to authentication while opening {reservation_url}. Final URL: {response.url}"
            )

        response.raise_for_status()

        if is_booking_login_page(response):
            raise BookingCookieExpiredError(
                f"Booking redirected to a login page while opening {reservation_url}. Final URL: {response.url}"
            )

        if not looks_like_booking_reservation_page(response.text):
            raise BookingCookieExpiredError(
                f"Booking reservation data was not found for {reservation_url}."
            )

        html = response.text

    record = extract_booking_reservation_data(html, reservation_url)

    if record.get("can_show_phone_link") and not record.get("guest_phone"):
        try:
            guest_phone = fetch_guest_phone_number(
                session=session,
                reservation_url=reservation_url,
                html=html,
                state=extract_golem_initial_state(html),
            )
            if guest_phone:
                record["guest_phone"] = guest_phone
                record["guest_phones"] = [guest_phone]
        except Exception as exc:
            record["guest_phone_fetch_error"] = str(exc)

    return record


def extract_message_bodies(msg):
    plain_parts = []
    html_parts = []

    if msg.is_multipart():
        for part in msg.walk():
            content_type = part.get_content_type()
            disposition = str(part.get("Content-Disposition", ""))

            if "attachment" in disposition.lower():
                continue

            try:
                payload = part.get_payload(decode=True)
                if payload is None:
                    continue

                charset = part.get_content_charset() or "utf-8"
                body = payload.decode(charset, errors="replace")

                if content_type == "text/plain":
                    plain_parts.append(body)
                elif content_type == "text/html":
                    html_parts.append(body)
            except Exception:
                continue
    else:
        try:
            payload = msg.get_payload(decode=True)
            if payload:
                charset = msg.get_content_charset() or "utf-8"
                body = payload.decode(charset, errors="replace")

                if msg.get_content_type() == "text/html":
                    html_parts.append(body)
                else:
                    plain_parts.append(body)
        except Exception:
            pass

    return "\n".join(plain_parts), "\n".join(html_parts)


def is_reservation_email(subject: str, plain_body: str, html_body: str) -> bool:
    text = f"{subject}\n{plain_body}\n{html_body}".lower()

    positive_keywords = [
        "reservation",
        "new booking",
        "new reservation",
        "modified reservation",
        "cancelled reservation",
        "cancellation",
        "cancelled",
        "modified",
        "check-in",
        "check out",
        "check-out",
        "guest",
        "arrival",
        "departure",
        "res_id",
        "confirmation",
    ]

    negative_keywords = [
        "performance",
        "opportunity",
        "newsletter",
        "promotion",
        "campaign",
        "insights",
        "genius",
        "visibility",
        "commission",
        "marketing",
        "sponsored",
        "boost your sales",
        "improve your ranking",
    ]

    has_positive = any(word in text for word in positive_keywords)
    has_negative = any(word in text for word in negative_keywords)

    return has_positive and not has_negative


def get_access_token() -> str:
    refresh_token = ensure_google_refresh_token()

    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET or not refresh_token:
        raise ValueError(
            "Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN in .env"
        )

    response = requests.post(
        "https://oauth2.googleapis.com/token",
        data={
            "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        },
        timeout=30,
    )

    if not response.ok:
        details = response.text
        try:
            details = json.dumps(response.json(), ensure_ascii=False)
        except ValueError:
            pass
        raise RuntimeError(
            f"Google token request failed with HTTP {response.status_code}: {details}"
        )

    data = response.json()

    access_token = data.get("access_token")
    if not access_token:
        raise RuntimeError(f"Could not get access token. Response: {data}")

    return access_token


def build_xoauth2_string(email_address: str, access_token: str) -> bytes:
    auth_string = f"user={email_address}\x01auth=Bearer {access_token}\x01\x01"
    return auth_string.encode("utf-8")


def xoauth2_login(mail: imaplib.IMAP4_SSL, email_address: str, access_token: str):
    auth_string = build_xoauth2_string(email_address, access_token)

    def auth_callback(_):
        return auth_string

    try:
        typ, data = mail.authenticate("XOAUTH2", auth_callback)
    except imaplib.IMAP4.error as exc:
        raise RuntimeError(
            "XOAUTH2 login failed. This usually means the SASL payload was rejected, "
            "the Gmail account does not allow IMAP, or the OAuth token lacks the Gmail scope. "
            f"Server response: {exc}"
        ) from exc

    if typ != "OK":
        raise RuntimeError(f"XOAUTH2 login failed: {data}")


def build_record_key(message_id: str, top_link: str, imap_id: str) -> str:
    clean_message_id = clean_text(message_id)
    if clean_message_id:
        return f"message_id:{clean_message_id}"
    if top_link:
        return f"top_link:{top_link}"
    return f"imap_id:{imap_id}"


def get_mailboxes_to_scan() -> list[str]:
    if MAILBOXES:
        mailboxes = [clean_text(item) for item in MAILBOXES.split(",")]
        return [item for item in mailboxes if item]
    return [MAILBOX]


def parse_email_datetime(value: str) -> datetime:
    cleaned = clean_text(value)
    if not cleaned:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        parsed = parsedate_to_datetime(cleaned)
    except Exception:
        return datetime.min.replace(tzinfo=timezone.utc)
    if parsed is None:
        return datetime.min.replace(tzinfo=timezone.utc)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def parse_iso_datetime(value: str) -> datetime | None:
    cleaned = clean_text(value)
    if not cleaned:
        return None
    try:
        parsed = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def fetch_message_datetime(mail: imaplib.IMAP4_SSL, mailbox_name: str, msg_id: bytes) -> datetime:
    mail.select(f'"{mailbox_name}"')
    status, msg_data = mail.fetch(msg_id, "(BODY.PEEK[HEADER.FIELDS (DATE)])")
    if status != "OK" or not msg_data:
        return datetime.min.replace(tzinfo=timezone.utc)
    raw = b""
    for item in msg_data:
        if isinstance(item, tuple) and len(item) > 1 and isinstance(item[1], (bytes, bytearray)):
            raw += item[1]
    if not raw:
        return datetime.min.replace(tzinfo=timezone.utc)
    header_msg = email.message_from_bytes(raw)
    return parse_email_datetime(decode_mime_words(header_msg.get("Date", "")))


def imap_since_date(value: datetime) -> str:
    return value.astimezone(timezone.utc).strftime("%d-%b-%Y")


def load_json_file(path: Path, default):
    if not path.exists():
        return default
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def atomic_write_text(path: Path, content: str, encoding: str = "utf-8"):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        "w",
        delete=False,
        dir=path.parent,
        encoding=encoding,
        newline="",
    ) as tmp:
        tmp.write(content)
        temp_name = tmp.name
    os.replace(temp_name, path)


def atomic_write_json(path: Path, data: Any):
    atomic_write_text(path, json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_processed_message_keys() -> set[str]:
    data = load_json_file(PROCESSED_MESSAGES_FILE, [])
    if isinstance(data, list):
        return {str(item) for item in data if item}
    return set()


def save_processed_message_keys(processed_keys: set[str]):
    atomic_write_json(PROCESSED_MESSAGES_FILE, sorted(processed_keys))


def get_record_email_datetime(record: dict[str, Any]) -> datetime | None:
    parsed = parse_email_datetime(str(record.get("date", "")))
    if parsed == datetime.min.replace(tzinfo=timezone.utc):
        return None
    return parsed


def derive_last_saved_email_datetime(bookings_by_res_id: dict[str, dict[str, Any]]) -> datetime | None:
    dates = []
    for record in bookings_by_res_id.values():
        if record.get("reservation_fetch_error"):
            continue
        parsed = get_record_email_datetime(record)
        if parsed is not None:
            dates.append(parsed)
    return max(dates) if dates else None


def load_last_saved_email_datetime(bookings_by_res_id: dict[str, dict[str, Any]]) -> datetime:
    data = load_json_file(LAST_SAVED_EMAIL_STATE_FILE, {})
    if isinstance(data, dict):
        saved_at = parse_iso_datetime(str(data.get("last_saved_email_at", "")))
        if saved_at is not None:
            return saved_at

    derived_at = derive_last_saved_email_datetime(bookings_by_res_id)
    if derived_at is None:
        derived_at = datetime.now(timezone.utc)

    atomic_write_json(
        LAST_SAVED_EMAIL_STATE_FILE,
        {
            "last_saved_email_at": derived_at.isoformat(),
            "source": "derived_from_existing_bookings" if derive_last_saved_email_datetime(bookings_by_res_id) else "created_now",
            "description": "Only Booking email events after this timestamp are processed when PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1.",
        },
    )
    print(f"Using last saved reservation email timestamp: {derived_at.isoformat()}")
    return derived_at


def save_last_saved_email_datetime(saved_reservations: list[dict[str, Any]]):
    if not saved_reservations:
        return

    existing = load_json_file(LAST_SAVED_EMAIL_STATE_FILE, {})
    current_at = None
    if isinstance(existing, dict):
        current_at = parse_iso_datetime(str(existing.get("last_saved_email_at", "")))

    saved_dates = [
        parsed
        for parsed in (get_record_email_datetime(record) for record in saved_reservations)
        if parsed is not None
    ]
    if not saved_dates:
        return

    newest_saved_at = max(saved_dates)
    if current_at is not None and newest_saved_at <= current_at:
        return

    atomic_write_json(
        LAST_SAVED_EMAIL_STATE_FILE,
        {
            "last_saved_email_at": newest_saved_at.isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "description": "Only Booking email events after this timestamp are processed when PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1.",
        },
    )
    print(f"Updated last saved reservation email timestamp: {newest_saved_at.isoformat()}")


def save_runner_status(status: str, **extra):
    payload = {
        "status": status,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        **extra,
    }
    atomic_write_json(RUNNER_STATUS_FILE, payload)


def load_activation_datetime() -> datetime:
    global RESET_ACTIVATION_STATE

    if RESET_ACTIVATION_STATE and ACTIVATION_STATE_FILE.exists():
        ACTIVATION_STATE_FILE.unlink()
        set_env_value("RESET_ACTIVATION_STATE", "0")
        RESET_ACTIVATION_STATE = False

    data = load_json_file(ACTIVATION_STATE_FILE, {})
    activated_at = parse_iso_datetime(str(data.get("activated_at", ""))) if isinstance(data, dict) else None
    if activated_at is not None:
        return activated_at

    activated_at = datetime.now(timezone.utc)
    atomic_write_json(
        ACTIVATION_STATE_FILE,
        {
            "activated_at": activated_at.isoformat(),
            "description": "Only Booking email events at or after this timestamp are processed when ONLY_EVENTS_AFTER_ACTIVATION=1.",
        },
    )
    print(f"Created activation timestamp: {activated_at.isoformat()}")
    return activated_at


def load_sent_notification_keys() -> set[str]:
    data = load_json_file(SENT_NOTIFICATIONS_FILE, [])
    if isinstance(data, list):
        return {str(item) for item in data if item}
    return set()


def save_sent_notification_keys(notification_keys: set[str]):
    atomic_write_json(SENT_NOTIFICATIONS_FILE, sorted(notification_keys))


def load_booking_state() -> dict[str, dict[str, Any]]:
    data = load_json_file(STATE_FILE, {})
    if not isinstance(data, dict):
        return {}
    return {str(key): value for key, value in data.items() if isinstance(value, dict)}


def save_booking_state(bookings_by_res_id: dict[str, dict[str, Any]]):
    atomic_write_json(STATE_FILE, bookings_by_res_id)


def booking_state_records(bookings_by_res_id: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    records = list(bookings_by_res_id.values())
    records.sort(key=lambda r: (
        r.get("checkin", ""),
        r.get("book_date", ""),
        r.get("reservation_id", ""),
    ))
    return records


def queue_existing_failed_fetches(
    bookings_by_res_id: dict[str, dict[str, Any]],
    reservations_to_refresh: set[str],
    pending_records_by_res_id: dict[str, dict[str, Any]],
):
    if not BOOKING_REQUEUE_FAILED_FETCHES:
        n = sum(
            1
            for r in bookings_by_res_id.values()
            if isinstance(r, dict) and (r.get("reservation_fetch_error") or "").strip() and r.get("top_link")
        )
        if n:
            print(
                f"BOOKING_REQUEUE_FAILED_FETCHES=0: not re-queuing {n} row(s) with reservation_fetch_error "
                "(only Gmail-driven events will refresh extranet this run).",
                flush=True,
            )
        return
    for reservation_id, record in bookings_by_res_id.items():
        if not record.get("reservation_fetch_error"):
            continue
        if not record.get("top_link"):
            continue
        reservations_to_refresh.add(reservation_id)
        pending_records_by_res_id[reservation_id] = dict(record)


def save_current_bookings_json(bookings_by_res_id: dict[str, dict[str, Any]]):
    records = booking_state_records(bookings_by_res_id)
    atomic_write_json(JSON_FILE, records)


def write_scraped_reservations_report(
    bookings_by_res_id: dict[str, dict[str, Any]],
    *,
    silent: bool = False,
) -> None:
    """
    Single fully formatted JSON file: every reservation row in state after this run
    (includes extranet fields when present, and reservation_fetch_error when fetch failed).
    """
    records: list[dict[str, Any]] = []
    for rid in sorted(bookings_by_res_id.keys(), key=lambda x: (len(str(x)), str(x))):
        row = bookings_by_res_id[rid]
        if not isinstance(row, dict):
            continue
        records.append(dict(sorted(row.items(), key=lambda kv: kv[0])))

    ok = sum(1 for r in records if not (r.get("reservation_fetch_error") or "").strip())
    err = len(records) - ok

    payload: dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "booking.com_scraping",
        "description": (
            "Snapshot of all active reservation records after Gmail scan and extranet refresh "
            "in this run. Rows may include reservation_fetch_error if the extranet page was not loaded."
        ),
        "summary": {
            "reservation_rows": len(records),
            "rows_without_fetch_error": ok,
            "rows_with_reservation_fetch_error": err,
        },
        "reservations": records,
    }
    atomic_write_json(SCRAPED_RESERVATIONS_REPORT_FILE, payload)
    if not silent:
        print(f"Formatted scrape report written: {SCRAPED_RESERVATIONS_REPORT_FILE}", flush=True)


def _log_booking_ingest_response(response: requests.Response, label: str) -> None:
    """Django ingest returns JSON counts; log so room-mapping failures are visible (HTTP can still be 200)."""
    try:
        data = response.json()
    except Exception:
        return
    if not isinstance(data, dict) or "created" not in data:
        return
    err_n = int(data.get("errors") or 0)
    emsgs = data.get("error_messages") or []
    sample = ""
    if err_n and isinstance(emsgs, list) and emsgs:
        sample = f" — e.g. {emsgs[0]!s}"[:220]
    print(
        f"Ingest API ({label}): created={data.get('created')} updated={data.get('updated')} "
        f"skipped={data.get('skipped')} errors={err_n} reconciled_canceled={data.get('reconciled_canceled', 0)}"
        f"{sample}",
        flush=True,
    )
    if err_n:
        print(
            "If errors mention Room / OTA mapping: set Django BOOKING_COM_FALLBACK_ROOM_NUMBER to an "
            "existing room_number, and add Admin → OTA room mappings for Booking unit types.",
            flush=True,
        )


def flush_scrape_progress(bookings_by_res_id: dict[str, dict[str, Any]], checkpoint: str = "") -> None:
    """Write `bookings_state.json` + formatted report after each reservation (not only at end of run)."""
    save_booking_state(bookings_by_res_id)
    write_scraped_reservations_report(bookings_by_res_id, silent=True)
    if checkpoint and BOOKING_CHECKPOINT_PRINTS:
        print(f"Progress checkpoint: {checkpoint}", flush=True)


def _post_booking_ingest_payload(payload: dict[str, Any]) -> None:
    if BOOKING_STANDALONE or not API_ENDPOINT_URL:
        return
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    if API_BEARER_TOKEN:
        headers["Authorization"] = f"Bearer {API_BEARER_TOKEN}"
    if API_KEY_HEADER and API_KEY_VALUE:
        headers[API_KEY_HEADER] = API_KEY_VALUE
    response = requests.post(
        API_ENDPOINT_URL,
        json=payload,
        headers=headers,
        timeout=API_TIMEOUT_SECONDS,
    )
    try:
        response.raise_for_status()
    except requests.exceptions.HTTPError as exc:
        body = (response.text or "")[:500]
        print(
            f"API POST failed {response.status_code} {API_ENDPOINT_URL}: {body or exc}",
            flush=True,
        )
        raise
    _log_booking_ingest_response(response, f"{payload.get('count', '?')} booking(s)")


def push_bookings_slice(bookings: list[dict[str, Any]], *, reconcile: bool) -> None:
    """POST a subset to Stayline ingest. Use ``reconcile=False`` for per-row updates (avoids mass-cancel)."""
    if BOOKING_STANDALONE or not API_ENDPOINT_URL or not bookings:
        return
    payload: dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "booking_scrap",
        "count": len(bookings),
        "bookings": bookings,
        "reconcile": reconcile,
    }
    _post_booking_ingest_payload(payload)
    print(f"Pushed {len(bookings)} row(s) to API (reconcile={reconcile}).", flush=True)


def save_current_bookings_csv(bookings_by_res_id: dict[str, dict[str, Any]]):
    records = booking_state_records(bookings_by_res_id)
    with tempfile.NamedTemporaryFile(
        "w",
        delete=False,
        dir=CSV_FILE.parent,
        newline="",
        encoding="utf-8-sig",
    ) as f:
        writer = csv.writer(f)
        writer.writerow(CSV_COLUMNS)

        for r in records:
            writer.writerow([
                r.get("record_key", ""),
                r.get("observed_at", ""),
                r.get("imap_id", ""),
                r.get("message_id", ""),
                r.get("date", ""),
                r.get("from", ""),
                r.get("subject", ""),
                r.get("top_link", ""),
                r.get("all_links_count", 0),
                r.get("reservation_id", ""),
                r.get("booking_number", ""),
                r.get("reservation_status", ""),
                r.get("property_name", ""),
                r.get("guest_name", ""),
                r.get("guest_email", ""),
                r.get("guest_phone", ""),
                r.get("guest_country_code", ""),
                r.get("guest_country", ""),
                r.get("booker_name", ""),
                r.get("book_date", ""),
                r.get("checkin", ""),
                r.get("checkout", ""),
                r.get("length_of_stay", ""),
                r.get("adults", ""),
                r.get("children", ""),
                r.get("preferred_language", ""),
                r.get("room_name", ""),
                r.get("meal_plan", ""),
                r.get("total_price_formatted", ""),
                r.get("commission_original_formatted", ""),
                r.get("plus_payment_formatted", ""),
                r.get("reservation_fetch_error", ""),
                r.get("guest_phone_fetch_error", ""),
                " | ".join(r.get("links", [])),
                r.get("plain_preview", ""),
            ])
        temp_name = f.name
    os.replace(temp_name, CSV_FILE)


def send_bookings_to_api(bookings_by_res_id: dict[str, dict[str, Any]]):
    if BOOKING_STANDALONE:
        print(
            "BOOKING_STANDALONE=1: skipping POST to Stayline / website API (no remote ingest).",
            flush=True,
        )
        return
    if not API_ENDPOINT_URL:
        return

    records = booking_state_records(bookings_by_res_id)
    if not API_SEND_FAILED_RECORDS:
        records = [record for record in records if not record.get("reservation_fetch_error")]

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "booking_scrap",
        "count": len(records),
        "bookings": records,
        "reconcile": True,
    }

    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    if API_BEARER_TOKEN:
        headers["Authorization"] = f"Bearer {API_BEARER_TOKEN}"
    if API_KEY_HEADER and API_KEY_VALUE:
        headers[API_KEY_HEADER] = API_KEY_VALUE

    response = requests.post(
        API_ENDPOINT_URL,
        json=payload,
        headers=headers,
        timeout=API_TIMEOUT_SECONDS,
    )
    try:
        response.raise_for_status()
    except requests.exceptions.HTTPError as exc:
        body = (response.text or "")[:500]
        print(
            f"API POST failed {response.status_code} {API_ENDPOINT_URL}: {body or exc}",
            flush=True,
        )
        raise
    _log_booking_ingest_response(response, f"full snapshot ({len(records)} row(s))")
    print(f"Sent {len(records)} bookings to API endpoint.")


def build_reservation_saved_notification_key(record: dict[str, Any]) -> str:
    record_key = clean_text(str(record.get("record_key", "")))
    if record_key:
        return f"reservation_saved:{record_key}"
    return f"reservation_saved:{record.get('reservation_id', '')}:{record.get('booking_event', '')}"


def send_reservation_saved_notifications(
    access_token: str,
    saved_reservations: list[dict[str, Any]],
    sent_notification_keys: set[str],
):
    if BOOKING_SUPPRESS_ALERT_EMAILS:
        return
    if not SEND_EMAIL_ON_RESERVATION_SAVE:
        return

    for record in saved_reservations:
        notification_key = build_reservation_saved_notification_key(record)
        if not notification_key or notification_key in sent_notification_keys:
            continue

        reservation_id = clean_text(str(record.get("reservation_id", "")))
        guest_name = clean_text(str(record.get("guest_name", "")))
        subject_event = clean_text(str(record.get("booking_event", "saved"))) or "saved"
        email_subject = f"Booking scraper: Reservation saved {reservation_id}".strip()

        details = [
            "A Booking reservation was successfully saved.",
            "",
            f"Event: {subject_event}",
            f"Reservation ID: {reservation_id}",
            f"Guest: {guest_name}",
            f"Property: {record.get('property_name', '')}",
            f"Check-in: {record.get('checkin', '')}",
            f"Check-out: {record.get('checkout', '')}",
            f"Phone: {record.get('guest_phone', '')}",
            f"Email: {record.get('guest_email', '')}",
            f"Total: {record.get('total_price_formatted', '')}",
            f"Booking link: {record.get('top_link') or record.get('reservation_page_url', '')}",
        ]

        send_booking_alert(access_token, email_subject, "\n".join(details))
        sent_notification_keys.add(notification_key)
        print(f"Reservation-saved email sent for {reservation_id} to {ALERT_EMAIL_TO}")


def _run_extranet_booking_refresh_loop(
    *,
    use_browser: bool,
    bookings_by_res_id: dict[str, dict[str, Any]],
    reservations_to_refresh: set[str],
    pending_records_by_res_id: dict[str, dict[str, Any]],
    pending_message_keys_by_res_id: dict[str, set[str]],
    access_token: str,
    saved_reservations: list[dict[str, Any]],
    processed_message_keys_to_add: set[str],
) -> None:
    booking_session = get_booking_session()
    booking_browser = BookingBrowserSession(booking_session, access_token) if use_browser else None
    cookie_expired_alert_sent = False
    if booking_browser is not None:
        if not BOOKING_HEADLESS:
            ch = BOOKING_BROWSER_CHANNEL or "bundled Chromium (Playwright)"
            print(
                "Opening the Booking browser now (Playwright-controlled). "
                "If Booking asks you to log in or verify, do it in THIS window — "
                "your normal Edge/Chrome app is separate and its login is not reused here.\n"
                f"Channel: {ch}; profile: {BOOKING_BROWSER_PROFILE_DIR}",
                flush=True,
            )
        try:
            booking_browser.start()
        except NotImplementedError as exc:
            print(
                "Playwright could not start the browser driver (asyncio subprocess not supported in this context). "
                "On Windows this should not happen in the subprocess worker; report Python/playwright versions.",
                flush=True,
            )
            raise RuntimeError(
                "Booking browser driver failed to start (NotImplementedError)."
            ) from exc
    try:
        first_booking_navigation = True
        for reservation_id in sorted(
            reservations_to_refresh,
            key=lambda value: pending_records_by_res_id.get(value, {}).get("imap_id", ""),
        ):
            record = pending_records_by_res_id.get(reservation_id)
            if not record:
                continue
            top_link = record.get("top_link", "")
            if not top_link:
                continue

            if not first_booking_navigation:
                booking_sleep_seconds = get_booking_sleep_seconds()
                if booking_sleep_seconds > 0:
                    print(f"Sleeping {booking_sleep_seconds:.1f}s before next Booking page...")
                    time.sleep(booking_sleep_seconds)
            first_booking_navigation = False

            try:
                reservation_details = fetch_booking_reservation_details(
                    booking_session,
                    top_link,
                    browser_session=booking_browser,
                )
                merged_record = dict(bookings_by_res_id.get(reservation_id, {}))
                merged_record.update(record)
                merged_record.update(reservation_details)
                merged_record["reservation_id"] = reservation_id or merged_record.get("reservation_id", "")
                merged_record.pop("reservation_fetch_error", None)
                bookings_by_res_id[merged_record["reservation_id"]] = merged_record
                saved_reservations.append(merged_record)
                processed_message_keys_to_add.update(pending_message_keys_by_res_id.pop(reservation_id, set()))
                print(f"Upserted booking {merged_record['reservation_id']}")
                if BOOKING_PUSH_EACH_RESERVATION and not BOOKING_STANDALONE and API_ENDPOINT_URL:
                    try:
                        push_bookings_slice([merged_record], reconcile=False)
                    except Exception as push_exc:
                        print(
                            f"Could not POST this reservation to the API "
                            f"({merged_record.get('reservation_id', '')}): {push_exc}",
                            flush=True,
                        )
            except BookingSessionChallengeError as exc:
                print(f"Booking session challenge while opening {top_link}: {exc}")
                if not cookie_expired_alert_sent:
                    try:
                        send_booking_alert(
                            access_token,
                            "Booking scraper alert: Login or verification required",
                            "The Booking scraper detected a Booking verification / 2FA page.\n\n"
                            f"Detected while opening reservation link: {top_link}\n"
                            f"Error: {exc}\n\n"
                            "Headless mode cannot click WAF/2FA in your normal browser. Use BOOKING_HEADLESS=0 once, "
                            "complete the check in the Playwright window, or refresh BOOKING_COOKIE_HEADER from DevTools "
                            "after you see the reservation page in Chrome.",
                        )
                        cookie_expired_alert_sent = True
                        print(f"Login/verification alert email sent to {ALERT_EMAIL_TO}")
                    except Exception as mail_exc:
                        print(f"Could not send login/verification alert email: {mail_exc}")
                record["reservation_fetch_error"] = str(exc)
                failed_record = dict(bookings_by_res_id.get(reservation_id, {}))
                failed_record.update(record)
                bookings_by_res_id[reservation_id] = failed_record
                print(
                    f"Skipped saving booking {reservation_id} (verification/WAF). "
                    "Continuing with other reservations."
                )
                flush_scrape_progress(bookings_by_res_id, checkpoint=f"error {reservation_id}")
                continue
            except BookingCookieExpiredError as exc:
                print(f"Booking session expired while opening {top_link}: {exc}")
                if not cookie_expired_alert_sent:
                    try:
                        alert_details = (
                            f"Detected while opening reservation link: {top_link}\n"
                            f"Error: {exc}"
                        )
                        if "login page" in str(exc).lower():
                            send_booking_alert(
                                access_token,
                                "Booking scraper alert: Login required",
                                "The Booking scraper detected a Booking login page.\n\n"
                                f"{alert_details}\n\n"
                                "Log in to Booking and run the scraper again.",
                            )
                        else:
                            send_cookie_expired_alert(
                                access_token,
                                alert_details,
                            )
                        cookie_expired_alert_sent = True
                        print(f"Booking auth alert email sent to {ALERT_EMAIL_TO}")
                    except Exception as mail_exc:
                        print(f"Could not send Booking auth alert email: {mail_exc}")
                print(
                    f"Skipped saving booking {reservation_id} because Booking auth expired. "
                    "It will be retried after you renew the cookie."
                )
                flush_scrape_progress(bookings_by_res_id, checkpoint=f"auth expired {reservation_id}")
                break
            except NotImplementedError as exc:
                record["reservation_fetch_error"] = "NotImplementedError: asyncio subprocess (browser driver)"
                failed_record = dict(bookings_by_res_id.get(reservation_id, {}))
                failed_record.update(record)
                bookings_by_res_id[reservation_id] = failed_record
                print(
                    "Fatal: Playwright cannot spawn the browser driver here (NotImplementedError). "
                    "Stopping extranet refresh instead of retrying every reservation.",
                    flush=True,
                )
                flush_scrape_progress(bookings_by_res_id, checkpoint=f"fatal driver {reservation_id}")
                break
            except Exception as exc:
                record["reservation_fetch_error"] = str(exc)
                failed_record = dict(bookings_by_res_id.get(reservation_id, {}))
                failed_record.update(record)
                bookings_by_res_id[reservation_id] = failed_record
                detail = str(exc).strip() or f"{type(exc).__name__} (no message)"
                print(f"Could not fetch reservation page for {top_link}: {detail}")
                flush_scrape_progress(bookings_by_res_id, checkpoint=f"fetch error {reservation_id}")
    finally:
        if booking_browser is not None:
            booking_browser.close()


def fetch_booking_messages(
    processed_message_keys: set[str] | None = None,
    bookings_by_res_id: dict[str, dict[str, Any]] | None = None,
    event_cutoff_at: datetime | None = None,
):
    if not EMAIL_USER:
        raise ValueError("Please set EMAIL_USER in your .env file")

    if processed_message_keys is None:
        processed_message_keys = set()
    if bookings_by_res_id is None:
        bookings_by_res_id = {}

    applied_events = []
    saved_reservations = []
    reservations_to_refresh = set()
    processed_message_keys_to_add = set()
    pending_message_keys_by_res_id: dict[str, set[str]] = {}
    pending_records_by_res_id: dict[str, dict[str, Any]] = {}
    access_token = get_access_token()

    mail = imaplib.IMAP4_SSL(IMAP_HOST, IMAP_PORT)
    xoauth2_login(mail, EMAIL_USER, access_token)

    mailbox_entries = []
    mailboxes_to_scan = get_mailboxes_to_scan()
    for mailbox_name in mailboxes_to_scan:
        status, _ = mail.select(f'"{mailbox_name}"')
        if status != "OK":
            print(f"Skipping mailbox {mailbox_name}: could not select it.")
            continue

        if event_cutoff_at is not None:
            search_query = f'(FROM "{SEARCH_FROM}" SINCE {imap_since_date(event_cutoff_at)})'
        else:
            search_query = f'(FROM "{SEARCH_FROM}")'

        status, data = mail.search(None, search_query)
        if status != "OK":
            print(f"Skipping mailbox {mailbox_name}: search failed.")
            continue

        mailbox_message_ids = data[0].split()
        mailbox_message_ids.sort(key=lambda item: int(item))
        if event_cutoff_at is None and MAX_EMAILS > 0:
            mailbox_message_ids = mailbox_message_ids[-MAX_EMAILS:]
        print(
            f"Found {len(mailbox_message_ids)} emails in mailbox {mailbox_name} "
            f"from search: {search_query}"
        )
        for msg_id in mailbox_message_ids:
            mailbox_entries.append((mailbox_name, msg_id))

    if len(mailboxes_to_scan) > 1:
        mailbox_entries.sort(key=lambda item: fetch_message_datetime(mail, item[0], item[1]))
    else:
        mailbox_entries.sort(key=lambda item: int(item[1]))
    if event_cutoff_at is None and MAX_EMAILS > 0:
        mailbox_entries = mailbox_entries[-MAX_EMAILS:]

    print(
        f"Scanning {len(mailbox_entries)} emails across mailboxes: "
        f"{', '.join(mailboxes_to_scan)}"
    )

    seen_mailbox_message_keys = set()
    for mailbox_name, msg_id in mailbox_entries:
        raw_mailbox_message_key = f"{mailbox_name}:{msg_id.decode(errors='ignore')}"
        if raw_mailbox_message_key in seen_mailbox_message_keys:
            continue
        seen_mailbox_message_keys.add(raw_mailbox_message_key)

        mail.select(f'"{mailbox_name}"')
        status, msg_data = mail.fetch(msg_id, "(RFC822)")
        if status != "OK":
            continue

        raw_email = msg_data[0][1]
        msg = email.message_from_bytes(raw_email)

        subject = decode_mime_words(msg.get("Subject", ""))
        from_ = decode_mime_words(msg.get("From", ""))
        date_ = decode_mime_words(msg.get("Date", ""))
        email_datetime = parse_email_datetime(date_)
        message_id = decode_mime_words(msg.get("Message-ID", ""))
        message_key = build_record_key(message_id, "", msg_id.decode(errors="ignore"))

        if message_key in processed_message_keys and not REFRESH_EXISTING_MESSAGES:
            continue

        if event_cutoff_at is not None and email_datetime <= event_cutoff_at:
            processed_message_keys_to_add.add(message_key)
            continue

        plain_body, html_body = extract_message_bodies(msg)

        urls = []
        urls.extend(extract_urls_from_text(plain_body))
        urls.extend(extract_urls_from_html(html_body))

        links = get_best_reservation_links(urls)

        if not links:
            processed_message_keys_to_add.add(message_key)
            continue

        top_link = links[0]
        reservation_id = extract_reservation_id(top_link)
        if not reservation_id:
            processed_message_keys_to_add.add(message_key)
            continue

        event_type = classify_booking_event(subject)
        record = {
            "imap_id": msg_id.decode(errors="ignore"),
            "message_id": message_id,
            "subject": clean_text(subject),
            "from": clean_text(from_),
            "date": clean_text(date_),
            "links": links,
            "top_link": top_link,
            "all_links_count": len(links),
            "plain_preview": clean_text(plain_body)[:300],
            "observed_at": datetime.now(timezone.utc).isoformat(),
            "reservation_id": reservation_id,
            "booking_event": event_type,
        }
        record["record_key"] = build_record_key(
            record["message_id"],
            record["top_link"],
            record["imap_id"],
        )

        if event_type == "cancelled":
            if reservation_id in bookings_by_res_id:
                del bookings_by_res_id[reservation_id]
                print(f"Removed cancelled booking {reservation_id}")
            else:
                print(f"Cancellation received for unknown booking {reservation_id}")
            reservations_to_refresh.discard(reservation_id)
            pending_records_by_res_id.pop(reservation_id, None)
            processed_message_keys_to_add.update(pending_message_keys_by_res_id.pop(reservation_id, set()))
            processed_message_keys_to_add.add(message_key)
            applied_events.append(record)
            continue

        pending_message_keys_by_res_id.setdefault(reservation_id, set()).add(message_key)
        pending_records_by_res_id[reservation_id] = record
        reservations_to_refresh.add(reservation_id)
        print(f"Queued {event_type} booking {reservation_id} for refresh")
        applied_events.append(record)

    mail.logout()
    queue_existing_failed_fetches(
        bookings_by_res_id,
        reservations_to_refresh,
        pending_records_by_res_id,
    )
    print(f"Refreshing {len(reservations_to_refresh)} active bookings from Booking extranet")

    if reservations_to_refresh:
        use_browser = BOOKING_FETCH_MODE == "browser"
        loop_kwargs = dict(
            use_browser=use_browser,
            bookings_by_res_id=bookings_by_res_id,
            reservations_to_refresh=reservations_to_refresh,
            pending_records_by_res_id=pending_records_by_res_id,
            pending_message_keys_by_res_id=pending_message_keys_by_res_id,
            access_token=access_token,
            saved_reservations=saved_reservations,
            processed_message_keys_to_add=processed_message_keys_to_add,
        )
        if use_browser:
            if sys.platform == "win32":
                print(
                    "Windows: running Booking browser refresh in an isolated subprocess "
                    "(Playwright's driver needs the process main thread; a worker thread hits NotImplementedError).",
                    flush=True,
                )
                ctx = multiprocessing.get_context("spawn")
                with concurrent.futures.ProcessPoolExecutor(max_workers=1, mp_context=ctx) as executor:
                    out = executor.submit(_playwright_extranet_process_entry, loop_kwargs).result()
                _merge_extranet_process_result(
                    bookings_by_res_id,
                    saved_reservations,
                    processed_message_keys_to_add,
                    out,
                )
            else:

                def _playwright_extranet_worker() -> None:
                    _prime_playwright_worker_event_loop()
                    _run_extranet_booking_refresh_loop(**loop_kwargs)

                with concurrent.futures.ThreadPoolExecutor(
                    max_workers=1, thread_name_prefix="booking_pw"
                ) as executor:
                    executor.submit(_playwright_extranet_worker).result()
        else:
            _run_extranet_booking_refresh_loop(**loop_kwargs)

    processed_message_keys.update(processed_message_keys_to_add)
    return bookings_by_res_id, processed_message_keys, applied_events, saved_reservations


def run_once():
    started_at = datetime.now(timezone.utc)
    save_runner_status("running", started_at=started_at.isoformat())
    if API_ENDPOINT_URL and not BOOKING_STANDALONE:
        print(
            f"Ingest endpoint: {API_ENDPOINT_URL} (Bearer set: {bool(API_BEARER_TOKEN)}). "
            "On Django, set BOOKING_COM_INGEST_SECRET to the same value as API_BEARER_TOKEN.",
            flush=True,
        )
    bookings_by_res_id = load_booking_state()
    if PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL:
        event_cutoff_at = load_last_saved_email_datetime(bookings_by_res_id)
    elif ONLY_EVENTS_AFTER_ACTIVATION:
        event_cutoff_at = load_activation_datetime()
    else:
        event_cutoff_at = None
    processed_message_keys = load_processed_message_keys()
    sent_notification_keys = load_sent_notification_keys()
    bookings_by_res_id, processed_message_keys, applied_events, saved_reservations = fetch_booking_messages(
        processed_message_keys=processed_message_keys,
        bookings_by_res_id=bookings_by_res_id,
        event_cutoff_at=event_cutoff_at,
    )
    save_booking_state(bookings_by_res_id)
    save_processed_message_keys(processed_message_keys)
    save_current_bookings_json(bookings_by_res_id)
    save_current_bookings_csv(bookings_by_res_id)
    write_scraped_reservations_report(bookings_by_res_id)
    save_last_saved_email_datetime(saved_reservations)
    access_token = get_access_token()
    try:
        send_reservation_saved_notifications(
            access_token,
            saved_reservations,
            sent_notification_keys,
        )
        save_sent_notification_keys(sent_notification_keys)
    except Exception as exc:
        print(f"Could not send reservation-saved email: {exc}")
    try:
        send_bookings_to_api(bookings_by_res_id)
    except Exception as exc:
        print(f"Could not send bookings to API endpoint: {exc}")

    print("\nDone.")
    print(f"Booking email events applied: {len(applied_events)}")
    print(f"Reservations successfully saved this run: {len(saved_reservations)}")
    print(f"Current active bookings saved to: {JSON_FILE}")
    print(f"Current active bookings saved to: {CSV_FILE}")
    print(f"Formatted full scrape report: {SCRAPED_RESERVATIONS_REPORT_FILE}")

    if applied_events:
        print("\nFirst result:")
        print("Subject:", applied_events[0]["subject"])
        print("Top link:", applied_events[0]["top_link"])

    save_runner_status(
        "idle",
        started_at=started_at.isoformat(),
        finished_at=datetime.now(timezone.utc).isoformat(),
        applied_events=len(applied_events),
        saved_reservations=len(saved_reservations),
        active_bookings=len(bookings_by_res_id),
    )


def main():
    if BOOKING_SUPPRESS_ALERT_EMAILS:
        print(
            "BOOKING_SUPPRESS_ALERT_EMAILS=1: scraper will not send login/challenge/cookie/"
            "reservation-saved/bot-failure alert emails.",
            flush=True,
        )
    if BOOKING_PUSH_EACH_RESERVATION and not BOOKING_STANDALONE:
        print(
            "BOOKING_PUSH_EACH_RESERVATION=1: each successful scrape POSTs to API with reconcile=false; "
            "end-of-run still sends full snapshot.",
            flush=True,
        )
    if not BOOKING_REQUEUE_FAILED_FETCHES:
        print(
            "BOOKING_REQUEUE_FAILED_FETCHES=0: rows with reservation_fetch_error are not re-queued for extranet "
            "(use for new-email-only runs; set to 1 to retry failed fetches).",
            flush=True,
        )
    if not BOOKING_PERSIST_COOKIE_HEADER_TO_ENV:
        print(
            "BOOKING_PERSIST_COOKIE_HEADER_TO_ENV=0: will not rewrite BOOKING_COOKIE_HEADER in .env "
            "(set to 1 to auto-save cookies from the Playwright session).",
            flush=True,
        )
    if BOOKING_STANDALONE and API_ENDPOINT_URL.strip():
        print(
            "Note: BOOKING_STANDALONE=1 — API_ENDPOINT_URL is set but Stayline ingest will still be skipped.",
            flush=True,
        )
    if not RUN_FOREVER:
        print("Single run (RUN_FOREVER=0); exiting after one pass.", flush=True)
        run_once()
        return

    print("Starting 24/7 watcher mode.")
    print(f"Polling every {POLL_INTERVAL_SECONDS:.0f}s. Error retry every {ERROR_RETRY_SECONDS:.0f}s.")

    last_failure_alert_key = None
    while True:
        try:
            run_once()
            last_failure_alert_key = None
            sleep_seconds = max(0.0, POLL_INTERVAL_SECONDS)
            print(f"Watcher sleeping {sleep_seconds:.0f}s before next scan...")
            time.sleep(sleep_seconds)
        except KeyboardInterrupt:
            save_runner_status("stopped", reason="KeyboardInterrupt")
            print("Watcher stopped by user.")
            break
        except Exception as exc:
            traceback_text = traceback.format_exc()
            save_runner_status(
                "error",
                error=str(exc),
                error_type=type(exc).__name__,
                traceback=traceback_text,
                retry_after_seconds=max(0.0, ERROR_RETRY_SECONDS),
            )
            print(f"Watcher error: {exc}")
            last_failure_alert_key = send_bot_failure_alert(
                exc,
                traceback_text,
                last_failure_alert_key,
            )
            print(f"Retrying in {ERROR_RETRY_SECONDS:.0f}s...")
            time.sleep(max(0.0, ERROR_RETRY_SECONDS))


if __name__ == "__main__":
    multiprocessing.freeze_support()
    if multiprocessing.current_process().name == "MainProcess":
        main()
