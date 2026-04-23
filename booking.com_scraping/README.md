# Booking Reservation Scraper

This project watches Booking.com reservation emails in Gmail, extracts reservation links, opens the Booking extranet to fetch reservation details, and saves the current booking state locally. It can also send the saved booking snapshot to an external API and email you when a reservation is successfully saved.

The scraper is designed to keep local JSON/CSV files intact. API delivery and email notifications are extra steps after local saving.

## Stayline (`skyline_booking`) integration

To push reservations into the **Stayline** Django API, configure `API_ENDPOINT_URL` to your backend ingest route and use the same bearer token as `BOOKING_COM_INGEST_SECRET`. Full wiring, env keys, Celery file polling, and room mapping are documented in the main repo:

- **`skyline_booking/docs/BOOKING_COM_SCRAPER_INTEGRATION.md`**
- **`skyline_booking/docs/BOOKING_COM_AUTO_SYNC.md`**
- **`skyline_booking/docs/AUTO_SYNC_QUICKSTART.md`**

Paths in docs are relative to the **Git repo root** (`skyline_booking/` — this folder is `booking.com_scraping/` inside it).

## Docker

- **`Dockerfile`** — Linux image (Playwright Chromium, no `pywin32`). Use **`BOOKING_COOKIE_HEADER`** for extranet cookies in containers.
- **`requirements-docker.txt`** — dependencies for the image; Windows dev machines can keep **`requirements.txt`** (includes `pywin32` for Chrome cookie decryption).
- Repo root **`docker-compose.agents.yml`** — run with CardLock agent; **`docs/DOCKER_SYNC_AGENTS.md`** — Compose, Docker Hub CI, API secrets, 24/7.

## Features

- Reads Gmail through OAuth2 and IMAP.
- Scans one or more Gmail mailboxes/labels, such as `booking,INBOX`.
- Extracts Booking extranet reservation links starting with `https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/booking.html?res_id`.
- Tracks reservations by `res_id`.
- Adds new bookings.
- Removes cancelled bookings.
- Updates modified bookings.
- Fetches reservation details from Booking extranet with either a visible browser session or direct HTTP requests.
- Uses a persistent browser profile for Booking login/session reuse.
- Sends login/verification alert emails when Booking asks for login, 2FA, Pulse approval, or auth assurance.
- Saves refreshed Booking cookies back into `.env`.
- Retries reservations that previously failed with `reservation_fetch_error`.
- Sends an email when a reservation is successfully saved.
- Optionally posts the current booking snapshot to an API endpoint.

## Project Files

```text
main.py
generate_refresh_token.py
requirements.txt
.env
README.md
output/
```

Important output files:

```text
output/bookings_state.json
output/booking_links.json
output/booking_links.csv
output/processed_messages.json
output/last_saved_reservation_email.json
output/sent_notifications.json
```

File purpose:

- `output/bookings_state.json` stores the internal current booking state by reservation ID.
- `output/booking_links.json` stores the current active booking list.
- `output/booking_links.csv` stores the current active booking list as CSV.
- `output/processed_messages.json` stores Gmail message keys that were already handled successfully.
- `output/last_saved_reservation_email.json` stores the latest successfully saved reservation email timestamp used by watcher mode.
- `output/sent_notifications.json` stores notification keys so saved-reservation emails are not duplicated.

## Installation

Install Python dependencies:

```powershell
pip install -r requirements.txt
```

Install Playwright browser support:

```powershell
python -m playwright install chromium
```

Run a syntax check:

```powershell
python -m py_compile main.py generate_refresh_token.py
```

## Running

Run the scraper:

```powershell
python main.py
```

## Standalone scrape (no Stayline / website API) + one formatted file

Use this when you only want Booking.com data on disk — **no** `POST` to your Django ingest API.

```env
BOOKING_STANDALONE=1
RUN_FOREVER=0
# Optional: clear API lines or leave them; they are ignored while BOOKING_STANDALONE=1
BOOKING_SCRAPED_REPORT_FILE=scraped_reservations_report.json
```

After **every** run (single or watcher loop), the scraper writes **`output/scraped_reservations_report.json`** (or whatever name you set under `OUTPUT_DIR`) with:

- `generated_at`, `summary` (row counts, how many have `reservation_fetch_error`)
- `reservations`: sorted list of objects with **alphabetically sorted keys** and **pretty-printed JSON** (`indent=2`)

Other outputs (`booking_links.json`, `booking_links.csv`, `bookings_state.json`) are unchanged.

### Why logging in inside Chrome does not “fix” the scraper

The scraper uses **Playwright** with its own profile (`.booking_browser_profile` by default). That is **not** the same browser as your daily Chrome/Edge. When you open the alert link and log in there, **only that window’s session** changes — headless Playwright still has its own cookies until you either:

- paste a fresh **`BOOKING_COOKIE_HEADER`** from DevTools on a page where you are already logged in, or  
- run with **`BOOKING_HEADLESS=0`** once and complete WAF / login **in the window Playwright opens**.

### `.env` no longer rewritten every run (cookie persistence)

By default **`BOOKING_PERSIST_COOKIE_HEADER_TO_ENV=0`**: the scraper **does not** overwrite `BOOKING_COOKIE_HEADER` in `.env` after each successful page (this used to cause constant churn). Set **`BOOKING_PERSIST_COOKIE_HEADER_TO_ENV=1`** only if you want the old auto-save behaviour.

### WAF / verification on many requests

Booking may show **AWS WAF or verification** after some navigations. In **headless** mode you cannot click through it. The scraper now **caps how long it waits** on that screen (`BOOKING_HEADLESS_CHALLENGE_WAIT_SECONDS`, default 120) and **continues with the next reservation** instead of stopping the whole batch after one failure.

### Quiet runs (no alert emails)

```env
BOOKING_SUPPRESS_ALERT_EMAILS=1
```

Skips **all** scraper-driven Gmail alerts: login required, verification, cookie expired, reservation-saved, and bot-failure emails. IMAP + scraping still run.

### Live file + incremental API push

While extranet refresh runs, the scraper updates **`bookings_state.json`** and **`scraped_reservations_report.json`** after **each** reservation (crash-safe). The final line at end of run still prints the report path once.

```env
BOOKING_PUSH_EACH_RESERVATION=1
BOOKING_STANDALONE=0
API_ENDPOINT_URL=http://127.0.0.1:8000/api/integrations/booking-com/ingest/
API_BEARER_TOKEN=<same as BOOKING_COM_INGEST_SECRET>
```

Each successful row is **POSTed immediately** with `"reconcile": false` so Django does not mass-cancel other OTA rows. **End of run** still sends the **full snapshot** (server default reconcile applies unless you add `"reconcile": false` to that path later).

Optional: `BOOKING_CHECKPOINT_PRINTS=1` prints a short line after each checkpoint (otherwise checkpoints are silent except `Pushed N row(s)...` when incremental API is on).

### Read scraper JSON from the backend

If the API server can read the same file the scraper writes (bind-mount or shared path), set in **Django** `.env`:

```env
BOOKING_COM_SCRAPER_REPORT_PATH=E:/path/to/booking.com_scraping/output/scraped_reservations_report.json
```

Then:

```http
GET /api/integrations/booking-com/report/
Authorization: Bearer <BOOKING_COM_INGEST_SECRET>
```

Returns the same JSON object as the file (or 404 if path missing / file absent).

## 24/7 Watcher Mode

To keep the scraper running continuously:

```env
RUN_FOREVER=1
POLL_INTERVAL_SECONDS=300
ERROR_RETRY_SECONDS=300
SEND_EMAIL_ON_BOT_FAILURE=1
BOT_FAILURE_ALERT_REPEAT=0
```

Behavior:

- Runs one full scan.
- Saves local JSON/CSV/state files.
- Sends reservation-save emails and API payloads if configured.
- Sleeps for `POLL_INTERVAL_SECONDS`.
- Repeats forever.
- If an unexpected error happens, writes the error to `output/runner_status.json`, sleeps for `ERROR_RETRY_SECONDS`, and retries.
- If `SEND_EMAIL_ON_BOT_FAILURE=1`, sends an email when the watcher fails unexpectedly.
- If `BOT_FAILURE_ALERT_REPEAT=0`, repeated identical errors are not emailed every retry loop.
- Press `Ctrl+C` in the terminal to stop it.

Watcher status is written to:

```text
output/runner_status.json
```

Recommended manual start:

```powershell
cd C:\Users\PC\Documents\booking_scrap
python main.py
```

For Windows 24/7 operation, run it from a terminal that stays open, or create a Windows Task Scheduler task that starts on login and runs:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "cd 'C:\Users\PC\Documents\booking_scrap'; python main.py"
```

Recommended normal mode is browser mode with a visible persistent profile:

```env
BOOKING_FETCH_MODE=browser
BOOKING_HEADLESS=0
BOOKING_BROWSER_CHANNEL=chrome
BOOKING_BROWSER_PROFILE_DIR=.booking_browser_profile
```

## Configuration

All configuration is stored in `.env`.

Do not commit `.env`, `output/`, or `.booking_browser_profile` to source control. They can contain secrets, Booking cookies, OAuth tokens, and guest data.

### Gmail

```env
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
EMAIL_USER=your-email@example.com
MAILBOX=INBOX
MAILBOXES=booking,INBOX
SEARCH_FROM=booking.com
```

`MAILBOXES` is preferred when you want to scan multiple Gmail labels. If `MAILBOXES` is empty, the scraper uses `MAILBOX`.

### Google OAuth

```env
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REFRESH_TOKEN=your-google-refresh-token
```

If `GOOGLE_REFRESH_TOKEN` is missing or still set to a placeholder, the script can start the Google consent flow and save the token automatically.

### Email Scan Window

```env
MAX_EMAILS=500
REFRESH_EXISTING_MESSAGES=0
```

Behavior:

- `MAX_EMAILS > 0` scans the latest N matching emails across configured mailboxes.
- `MAX_EMAILS=0` scans all matching emails.
- When `PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1`, `MAX_EMAILS` is not used as a cap. The scraper searches Gmail for all Booking emails since the last saved reservation email date, then filters by the exact timestamp in `output/last_saved_reservation_email.json`.
- Emails are processed oldest to newest inside the selected window so cancellations and modifications apply in the correct order.
- `REFRESH_EXISTING_MESSAGES=1` allows already processed emails to be processed again.

### Last Saved Email Watcher Mode

```env
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1
ONLY_EVENTS_AFTER_ACTIVATION=0
RESET_ACTIVATION_STATE=0
```

When `PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1`, the scraper only processes Booking emails newer than the latest reservation email that was successfully fetched and saved.

The checkpoint is stored in:

```text
output/last_saved_reservation_email.json
```

On the first run, if this file does not exist, the scraper derives the checkpoint from existing successfully saved bookings in `output/bookings_state.json`. If no saved booking exists yet, it starts from the current time.

Existing JSON/CSV data is not deleted.

Activation mode is still available as a fallback, but it should normally stay disabled:

```env
ONLY_EVENTS_AFTER_ACTIVATION=0
```

To restart the watcher from the current time:

```env
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=0
ONLY_EVENTS_AFTER_ACTIVATION=1
RESET_ACTIVATION_STATE=1
```

Run once, then set it back to:

```env
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1
ONLY_EVENTS_AFTER_ACTIVATION=0
RESET_ACTIVATION_STATE=0
```

### Booking Auth And Browser

```env
BOOKING_FETCH_MODE=browser
BOOKING_HEADLESS=0
BOOKING_BROWSER_CHANNEL=chrome
BOOKING_BROWSER_PROFILE_DIR=.booking_browser_profile
BOOKING_LOGIN_WAIT_SECONDS=900
BOOKING_COOKIE_SOURCE=auto
BOOKING_COOKIE_BROWSER=chrome
BOOKING_COOKIE_HEADER=
```

#### How to fill `BOOKING_COOKIE_HEADER` (especially Docker / headless)

The scraper needs the same **session cookies** your browser sends to **admin.booking.com** after you are logged into the hotel extranet. In Docker there is no browser window, so you **copy this header from Chrome or Edge** and paste it into `.env` on **one long line**.

1. Open **Chrome** or **Microsoft Edge** on your PC (not inside Docker).
2. Go to **`https://admin.booking.com`** and sign in until you see the extranet (property / reservations — not only the public booking.com homepage).
3. Open DevTools: **F12** or **Ctrl+Shift+I** (or right‑click the page → **Inspect**).
4. Open the **Network** tab. Enable **Preserve log** if you see it.
5. Press **F5** to reload the page, or navigate to a reservation list so new requests appear.
6. In the request list, click a row whose **Domain** is **`admin.booking.com`** (pick a **document** or **fetch/xhr** entry, not always a tiny `.png` if it has no cookies).
7. In the right panel, select **Headers** (sometimes **Headers** → **Request Headers**).
8. Scroll to **`cookie`** (or **`Cookie`**) under **Request Headers**. It is one very long line (`name=value` pairs separated by `; `).
9. Copy the **full value** of that header:
   - Chrome: right‑click the **cookie** row → **Copy value** (best), or select the text carefully.
   - Edge: same idea — copy everything after `cookie:`.
10. In `booking.com_scraping/.env`, set exactly (no line breaks in the middle):

    ```env
    BOOKING_COOKIE_HEADER=paste_the_entire_copied_string_here
    ```

11. Save the file and **restart** the scraper (or recreate the Docker container).

**Important**

- This string **expires** (often hours or days). When the scraper starts seeing the login page again, repeat the steps and replace the line.
- Treat it like a **password**: do not commit `.env`, do not paste in chat screenshots publicly.
- If the scraper still shows login, try copying cookies from a request made **after** you open a real reservation URL on the extranet (same session as the links in emails).
- **Docker / persistent profile:** The Playwright profile directory can keep **old** cookies. The scraper **always reapplies** `BOOKING_COOKIE_HEADER` on startup so new `.env` values are not ignored. If you ever need a clean slate: remove the named volume for the profile (see `docker-compose.agents.yml`) or delete `.booking_browser_profile` on the host when not using Docker.

Browser mode opens a visible browser window using the persistent profile in `BOOKING_BROWSER_PROFILE_DIR`.

If Booking asks for login, 2FA, Pulse approval, or auth assurance:

- the scraper sends an alert email
- the browser stays open
- you complete the flow manually
- the scraper continues after the reservation page loads
- refreshed Booking cookies are saved back into `.env`

### Booking Navigation Delay

The delay applies only between Booking reservation page navigations. Gmail scanning does not sleep.

Fixed delay:

```env
SLEEP_SECONDS=10
SLEEP_RANDOM_MIN_SECONDS=0
SLEEP_RANDOM_MAX_SECONDS=0
```

Random delay:

```env
SLEEP_RANDOM_MIN_SECONDS=7
SLEEP_RANDOM_MAX_SECONDS=18
```

If `SLEEP_RANDOM_MAX_SECONDS` is greater than `0`, the scraper uses a random delay in that range and ignores fixed `SLEEP_SECONDS`.

### Saved Reservation Emails

```env
SEND_EMAIL_ON_RESERVATION_SAVE=1
ALERT_EMAIL_TO=you@example.com
```

After a reservation is successfully fetched and saved, the scraper sends a success email with the reservation ID, guest name, dates, phone/email if available, total price, and Booking link.

Success notifications are deduplicated with `output/sent_notifications.json`.

If a reservation fetch fails, no success email is sent until a later retry saves it successfully.

### API Delivery

API delivery is optional. If `API_ENDPOINT_URL` is blank, the scraper skips this step.

```env
API_ENDPOINT_URL=https://your-api.example.com/bookings
API_BEARER_TOKEN=
API_KEY_HEADER=
API_KEY_VALUE=
API_TIMEOUT_SECONDS=30
API_SEND_FAILED_RECORDS=1
```

When configured, the scraper sends a `POST` request after local JSON/CSV files are saved.

Example payload shape:

```json
{
  "generated_at": "2026-04-12T00:00:00+00:00",
  "source": "booking_scrap",
  "count": 1,
  "bookings": []
}
```

Authentication options:

- `API_BEARER_TOKEN` sends `Authorization: Bearer <token>`.
- `API_KEY_HEADER` and `API_KEY_VALUE` send a custom API-key header.

If the API request fails, the scraper prints the error and keeps local JSON/CSV data intact.

## Booking Event Logic

The scraper classifies emails by subject:

- New booking emails are treated as `upsert`.
- Modified booking emails are treated as `modified` and refresh the reservation.
- Cancelled or canceled booking emails are treated as `cancelled` and remove that reservation from current state.

For each selected scan window, emails are processed oldest to newest. This matters because a later cancellation should remove an earlier booking.

## Retry Logic

Reservations with `reservation_fetch_error` are automatically queued for retry on future runs when they still have a `top_link`.

When retry succeeds:

- reservation details are saved
- `reservation_fetch_error` is removed
- the success notification email can be sent

When retry fails:

- the error remains in the record
- the booking stays eligible for another retry

## Common Operations

Run the scraper:

```powershell
python main.py
```

Scan all historical Booking emails:

```env
MAX_EMAILS=0
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=0
ONLY_EVENTS_AFTER_ACTIVATION=0
```

Watch only emails newer than the last successfully saved reservation email:

```env
MAX_EMAILS=10
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1
ONLY_EVENTS_AFTER_ACTIVATION=0
RESET_ACTIVATION_STATE=0
```

Force old processed emails to be rechecked:

```env
REFRESH_EXISTING_MESSAGES=1
```

Run once, then usually set it back:

```env
REFRESH_EXISTING_MESSAGES=0
```

Disable API sending:

```env
API_ENDPOINT_URL=
```

Disable saved-reservation email notifications:

```env
SEND_EMAIL_ON_RESERVATION_SAVE=0
```

## Troubleshooting

No Booking email found:

- Check `MAILBOXES`.
- Check Gmail label names.
- If `PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1`, check `output/last_saved_reservation_email.json`.
- If `PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=0`, check `MAX_EMAILS`; if many emails arrived since the last run, increase it or set it to `0`.
- Confirm the email has a reservation link starting with the configured Booking prefix.

Reservation stuck with `reservation_fetch_error`:

- It will retry automatically on future runs.
- Complete Booking login/2FA in the visible browser if prompted.
- Keep `BOOKING_FETCH_MODE=browser` for better handling of Booking verification pages.

No login or 2FA alert email:

- Check `ALERT_EMAIL_TO`.
- Check spam/promotions.
- Confirm Gmail OAuth still works.
- Run the script and watch console output for `Login/verification alert email sent`.

API send failed:

- Local JSON/CSV files are still saved.
- Check `API_ENDPOINT_URL`.
- Check token/header configuration.
- Check API server logs.

Browser closes during login:

- The scraper is designed to wait during login and verification.
- Increase `BOOKING_LOGIN_WAIT_SECONDS`.
- Do not close the Playwright browser manually while the script is waiting.

## Privacy And Security

Keep these private:

```text
.env
.booking_browser_profile/
output/
```

They may contain:

- Google OAuth tokens
- Booking cookies
- Booking session profile data
- guest names
- guest phone numbers
- reservation details

## Recommended Production Setup

For regular operation:

```env
MAILBOXES=booking,INBOX
MAX_EMAILS=100
PROCESS_EVENTS_AFTER_LAST_SAVED_EMAIL=1
ONLY_EVENTS_AFTER_ACTIVATION=0
RESET_ACTIVATION_STATE=0
REFRESH_EXISTING_MESSAGES=0
BOOKING_FETCH_MODE=browser
BOOKING_HEADLESS=0
SEND_EMAIL_ON_RESERVATION_SAVE=1
```

For fully unattended production use, an official Booking Connectivity API integration is preferable to browser scraping.
