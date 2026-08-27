# Docker: Booking.com scraper + CardLock `website_sync`

This guide explains the **Docker images** for **`booking.com_scraping`** (Gmail + Booking extranet → JSON + optional HTTP ingest) and **`website_sync`** (CardLock `.mdb` → HTTP ingest), how they talk to the **Stayline API**, how to run them **24/7**, and how to **build/push images on GitHub Actions → Docker Hub**.

**Repo layout:** **`skyline_booking`** is usually the GitHub repo root (`booking.com_scraping/` lives here). Some workspaces keep **`website_sync/`** as a **sibling** folder next to `skyline_booking/` (e.g. `Room-Booking/website_sync`). In that case **`docker-compose.agents.yml`** uses **`../website_sync`** for the CardLock image build and config mount — run Compose from **`skyline_booking/`** as before. CI (`.github/workflows/docker-hub-sync-agents.yml`) still expects `website_sync` at the paths configured in the workflow.

---

## 0. Dono agents 24/7 kaise chalain (short)

1. **VPS / PC** jahan Docker chal sakta ho (Windows Server + Docker Desktop ya Linux).
2. Repo clone karein, **`skyline_booking`** root par `cd` karein.
3. **`booking.com_scraping/.env`** bharain: `RUN_FOREVER=1`, Gmail tokens, **`BOOKING_COOKIE_HEADER`**, **`API_ENDPOINT_URL`** + **`API_BEARER_TOKEN`** (= backend **`BOOKING_COM_INGEST_SECRET`**).
4. **`website_sync/config.docker.json`** bharain (path: **`../website_sync/`** jab `website_sync` repo root ke bahar sibling ho; warna **`website_sync/`**): API URL + **`X-Cardlock-Ingest-Key`** (= **`CARDLOCK_INGEST_SECRET`**).
5. **`.env.agents`** mein **`CARDLOCK_MDB_HOST_PATH`** = host par `CardLock.mdb` ka asli path.
6. Command:

   ```bash
   docker compose -f docker-compose.agents.yml --env-file .env.agents up -d --build
   ```

   **`restart: unless-stopped`** dono services par hai — machine reboot ke baad bhi Docker unhe dubara uthata hai. API ko container se reachable hona chahiye (public HTTPS ya same Docker network).

---

## 1. What each container does

| Folder | Role | API on your website |
|--------|------|---------------------|
| **`booking.com_scraping`** | Polls Gmail (IMAP + OAuth2), may use **Playwright** against Booking **extranet**, writes `bookings_state.json`, optionally **POSTs** payload | `POST /api/integrations/booking-com/ingest/` — auth: `Authorization: Bearer …` matching **`BOOKING_COM_INGEST_SECRET`** |
| **`website_sync`** | Reads **CardLock.mdb** via **ODBC** (Linux: **MDBTools** driver), diffs rows, POSTs events | `POST /api/integrations/cardlock/events/` — auth: **`X-Cardlock-Ingest-Key`** (or Bearer) matching **`CARDLOCK_INGEST_SECRET`** |

**Always-on behaviour:** Both apps already support long-running mode (`RUN_FOREVER=1` for the scraper; default loop in `website_sync/agent.py`). In Docker, add **`restart: unless-stopped`** (see `docker-compose.agents.yml`) so the daemon restarts after reboot or crash. For production, run the stack on a **VPS**, **Docker Swarm**, **Kubernetes**, or a PaaS that supports always-on containers.

**Windows vs Linux:** The scraper used to **require `pywin32`** only when reading cookies from **Windows Chrome profiles**. In Docker/Linux you must supply **`BOOKING_COOKIE_HEADER`** (cookie string from a logged-in extranet session) or mount a profile and use **`browser_cookie3`** paths that work inside the container (advanced). **`website_sync`** on Windows often uses **Microsoft Access ODBC**; in Linux containers this image uses **`MDBTools`** — set **`db_driver`** to `MDBTools` in `config.docker.json`.

---

## 1a. Door-lock `CardLock.mdb`: path internet / image se nahi aata

**Short answer:** `CardLock.mdb` **CardLock (D801) lock software** ke saath **us hi computer par** hoti hai jahan front-desk / lock system install hai. Docker image ya GitHub is file ko download nahi karta — **aap manually path set karte ho**, phir Docker (agar use kar rahe ho) us host path ko container ke andar mount karta hai.

| Sawal | Jawab |
|--------|--------|
| **File milti kahan hai?** | Windows par woh folder jahan CardLock install hai (misal: `D:\D801 Smart Locks System\CardLock.mdb`). Software chalte waqt yahi DB update hoti hai. |
| **Kya agent khud path “discover” karta hai?** | **Nahi.** Koi public API nahi jo `.mdb` ka URL de. `website_sync` sirf woh path read karta hai jo **`database_path`** (`config.json` / `config.docker.json`) ya Docker mount se milta hai. |
| **`CARDLOCK_MDB_HOST_PATH` kya hai?** | **Docker host** (jis machine par `docker compose` chal raha hai) par `.mdb` ka **poora absolute path**. Compose is file ko container mein `/data/CardLock.mdb` par **read-only bind mount** karti hai; agent ODBC se wahi file kholta hai. |
| **Docker cloud par, `.mdb` wahan nahi?** | Phir **yeh container wahan CardLock data nahi utha sakta** jab tak aap (1) **usi PC par** Docker Desktop na chalao jahan `.mdb` hai, ya (2) **network share (SMB)** se woh path host ko visible na karo, ya (3) agent **Docker ke bagair** seedha reception PC par `python website_sync/agent.py` chalao jo API ko HTTPS se hit kare. |
| **“Online” backend se .mdb?** | Backend sirf **HTTP POST** (`/api/integrations/cardlock/events/`) se events leta hai. `.mdb` read **sirf agent** (ya Windows par Django + `CARDLOCK_DATABASE_PATH`) karta hai — cloud API khud hotel ke disk se connect nahi hota. |

**Practical steps (Windows + Docker Desktop, same PC as CardLock):**

1. File Explorer mein `CardLock.mdb` dhoondho (search by name on `C:` / `D:` if needed).
2. Path copy karo, e.g. `D:\D801 Smart Locks System\CardLock.mdb`.
3. `skyline_booking\.env.agents` mein likho: `CARDLOCK_MDB_HOST_PATH=D:/D801 Smart Locks System/CardLock.mdb` (slashes forward bhi chal sakte hain).
4. `docker compose -f docker-compose.agents.yml ... up -d` — ab container ke andar `/data/CardLock.mdb` wahi file dikhegi.

**Agar API Linux cloud par hai aur `.mdb` sirf hotel PC par hai:** Agent **hotel PC** par chalao (native Python ya Docker **usi machine** par), `config.docker.json` / `config.json` mein `api.base_url` apna **public** `https://...` rakho. Cloud par sirf image chalane se `.mdb` magically nahi milegi.

---

## 2. Local build and run (Docker Compose)

From the **Git repo root** (`skyline_booking/` — the folder that contains `backend/`, `docker-compose.yml`, and `docker-compose.agents.yml`):

1. **Booking scraper env**

   ```bash
   cp booking.com_scraping/.env.docker.example booking.com_scraping/.env
   ```

   Edit **`booking.com_scraping/.env`**: Gmail OAuth vars, **`BOOKING_COOKIE_HEADER`**, **`API_ENDPOINT_URL`**, **`API_BEARER_TOKEN`** (same secret as backend **`BOOKING_COM_INGEST_SECRET`**), and `RUN_FOREVER=1`.

2. **CardLock agent config** (use **`../website_sync`** when that folder sits next to `skyline_booking/`)

   ```bash
   cp ../website_sync/config.docker.example.json ../website_sync/config.docker.json
   ```

   Set **`api.base_url`**, **`events_endpoint`**, and **`X-Cardlock-Ingest-Key`** to match **`CARDLOCK_INGEST_SECRET`**. Set **`database_path`** only if you override the compose mount (default in example is `/data/CardLock.mdb`).

3. **Host path to `.mdb`**

   ```bash
   cp .env.agents.example .env.agents
   ```

   Set **`CARDLOCK_MDB_HOST_PATH`** to the **absolute path on the host** of `CardLock.mdb` (Docker will mount it read-only at `/data/CardLock.mdb` inside the container).

4. **Start**

   ```bash
   docker compose -f docker-compose.agents.yml --env-file .env.agents up -d --build
   docker compose -f docker-compose.agents.yml logs -f
   ```

5. **Backend:** Ensure **`BOOKING_COM_INGEST_SECRET`** and **`CARDLOCK_INGEST_SECRET`** are set in **`backend/.env`** (or your deployment env) and that your API is reachable from the agent containers (public HTTPS URL, or attach both stacks to the same user-defined Docker network).

---

## 3. Run pre-built images from Docker Hub

After CI pushes images (see §4), on any host with Docker:

```bash
docker pull YOUR_DOCKERHUB_USER/skyline-booking-com-scraper:latest
docker pull YOUR_DOCKERHUB_USER/skyline-cardlock-sync-agent:latest
```

Run with the same **env files**, **bind mounts**, and **`restart`** policy as in `docker-compose.agents.yml`, but replace `build:` with `image: YOUR_DOCKERHUB_USER/skyline-booking-com-scraper:latest` (and similarly for CardLock).

---

## 4. GitHub Actions → Docker Hub

Workflow file: **`.github/workflows/docker-hub-sync-agents.yml`** at the **repo root** (same level as `booking.com_scraping/` and `website_sync/`).

1. Docker Hub → **Account Settings** → **Security** → create an **access token**.
2. GitHub repo → **Settings** → **Secrets and variables** → **Actions**:
   - **`DOCKERHUB_USERNAME`**
   - **`DOCKERHUB_TOKEN`** (the access token)
3. Push to **`main`** / **`master`** (when agent paths change) or run **Actions → Docker Hub — sync agents → Run workflow**.

Published tags (default image names):

- **`DOCKERHUB_USERNAME/skyline-booking-com-scraper:latest`**
- **`DOCKERHUB_USERNAME/skyline-cardlock-sync-agent:latest`**
- Same images tagged **`sha-<commit>`** for traceability.

---

## 5. Data flow (API → website)

1. **Booking:** Scraper posts JSON to **`/api/integrations/booking-com/ingest/`** → Django ingests into reservations / OTA fields. Mobile/web read the normal **bookings API**.
2. **CardLock:** Agent posts to **`/api/integrations/cardlock/events/`** → door lock / sync models update; admin UI shows recent sync where implemented.

Optional: mount **`bookings_state.json`** into the backend stack using **`skyline_booking/docker-compose.sync.yml`** (file polling) instead of HTTP ingest — see **`BOOKING_COM_AUTO_SYNC.md`**.

### 5.1 Dono agents validate kaise karein (data aa raha hai?)

Run Compose from **`skyline_booking/`** (jahan `docker-compose.agents.yml` hai).

**1) Containers running**

```powershell
docker compose -f docker-compose.agents.yml ps
```

Dono services **`running`** honi chahiye. Agar **`Exited`** hai to `logs` dekho (neeche).

**2) Booking.com scraper — logs + output file**

```powershell
docker compose -f docker-compose.agents.yml logs booking-com-scraper --tail 80
```

Dhoondo: Gmail/IMAP connect, extranet run, **`ingest`** / **`200`** / **`bookings`** jaisi cheezen. Errors: `401` → `API_BEARER_TOKEN` = backend **`BOOKING_COM_INGEST_SECRET`**; connection errors → `API_ENDPOINT_URL` container se reachable ho (same machine = `http://host.docker.internal:8000` Windows/Mac par test kiya ja sakta hai).

Output JSON volume ke andar **`/app/output`** par likha jata hai:

```powershell
docker compose -f docker-compose.agents.yml exec booking-com-scraper ls -la /app/output
```

Agar **`bookings_state.json`** (ya project ke hisaab se jo file ban rahi ho) dikhe aur size badhti ho to agent data bana raha hai. HTTP ingest on ho to backend par **Admin → Reservations** / OTA bookings mein naye/updated rows dikhenge.

**3) `website_sync` (CardLock) — logs + API**

```powershell
docker compose -f docker-compose.agents.yml logs website-sync --tail 80
```

Dhoondo: ODBC **`MDBTools`**, rows read, **`POST`**, **`200`** / success. **`401`** → `../website_sync/config.docker.json` mein **`X-Cardlock-Ingest-Key`** = Django **`CARDLOCK_INGEST_SECRET`**. **`pyodbc` / open .mdb errors** → `CARDLOCK_MDB_HOST_PATH` sahi ho, file mount ho (`/data/CardLock.mdb` container mein).

Quick check: container ke andar file maujood:

```powershell
docker compose -f docker-compose.agents.yml exec website-sync test -f /data/CardLock.mdb && echo OK || echo MISSING_MDB
```

Backend par verify: **Admin → Door locks** (recent sync / events jahan UI mein dikhe — see **`DOOR_LOCK_AUTO_SYNC.md`**).

**4) Dono ek saath live logs**

```powershell
docker compose -f docker-compose.agents.yml logs -f
```

Ctrl+C se band. Har agent alag:

```powershell
docker compose -f docker-compose.agents.yml logs -f booking-com-scraper
docker compose -f docker-compose.agents.yml logs -f website-sync
```

**5) API seedha test (optional)**

- Booking ingest: `POST https://<api>/api/integrations/booking-com/ingest/` with header `Authorization: Bearer <BOOKING_COM_INGEST_SECRET>` — scraper yehi karta hai.
- Optional **read scraper export from API**: mount `booking.com_scraping/output/scraped_reservations_report.json` (or copy path) and set Django **`BOOKING_COM_SCRAPER_REPORT_PATH`**, then `GET /api/integrations/booking-com/report/` with the same Bearer secret returns that JSON.
- CardLock: `POST https://<api>/api/integrations/cardlock/events/` with header `X-Cardlock-Ingest-Key: <CARDLOCK_INGEST_SECRET>` — agent yehi bhejta hai.

Agar ye endpoints curl/Postman se **401** dein to pehle secrets align karo; **200/201** + body se confirm hota hai ke Django accept kar raha hai.

---

## 6. Troubleshooting

- **401 on Booking ingest:** `API_BEARER_TOKEN` in scraper `.env` must equal **`BOOKING_COM_INGEST_SECRET`** (no extra spaces).
- **401 on CardLock:** Header **`X-Cardlock-Ingest-Key`** must equal **`CARDLOCK_INGEST_SECRET`**.
- **Scraper cannot log in to Booking in Docker:** Set a fresh **`BOOKING_COOKIE_HEADER`** from a browser session on the extranet (open **admin.booking.com**, DevTools → Network → copy **Cookie** from a request); Playwright headless cannot show you a login window. If reservations never appear in Django, extranet fetch is still failing — check scraper logs for **login page** / **Upserted booking**.
- **Huge `BOOKING_LOGIN_WAIT_SECONDS`:** Values like billions of seconds blocked **`run_once`** for effectively forever, so **`send_bookings_to_api`** rarely ran. The scraper now caps this (and Docker headless waits ~3 minutes max) so cycles complete; you still need valid cookies for real data.
- **Docker: `Chromium distribution 'chrome' is not found at /opt/google/chrome`:** The image installs **Playwright Chromium**, not Google Chrome. Keep **`BOOKING_BROWSER_CHANNEL` empty** (default) or set it in **`docker-compose.agents.yml`** / `.env` as `BOOKING_BROWSER_CHANNEL=` so Playwright uses bundled Chromium. Only set `BOOKING_BROWSER_CHANNEL=chrome` on a machine that has **Google Chrome** installed.
- **`BOOKING_FETCH_MODE`:** Extranet Playwright mode requires **`browser`** (not only `playwright` in older examples — `main.py` now maps `playwright` → `browser`). With **`requests`**, only HTTP fetch is used (often blocked by Booking WAF without browser).
- **“Email nahi aayi” vs logs:** Gmail/IMAP can still show **“Found N emails”** while extranet **fetch** fails — those are different steps. Links come from **already-received** Booking emails in the mailbox; fixing Playwright (above) fixes opening those links in Docker.
- **ODBC / MDB in `website_sync` container:** Confirm driver name with:

  ```bash
  docker run --rm YOUR_USER/skyline-cardlock-sync-agent:latest odbcinst -q -d
  ```

  If your distro registers a different name, set **`db_driver`** in `config.docker.json` accordingly.

---

## 7. Related docs

- **`booking.com_scraping/README.md`**, **`BOOKING_COM_SCRAPER_INTEGRATION.md`**
- **`website_sync/README.md`**, **`DOOR_LOCK_AUTO_SYNC.md`**, **`AUTO_SYNC_QUICKSTART.md`**
- **`docker-compose.sync.yml`** (mount scraper JSON into Django)
- **`DOCKER_HUB_BUILD_PUSH.md`** (main backend / DB / frontend images)
