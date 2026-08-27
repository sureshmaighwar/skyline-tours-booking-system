# Security rotation runbook (Stayline / Skyline)

**Purpose:** Rotate credentials after exposure, suspected leak, or policy. **Do not** paste real secrets into Git, chat, or this file—use placeholders such as `your-new-secret-here`.

**Canonical location:** `skyline_booking/docs/SECURITY_ROTATION_RUNBOOK.md`  
**Alias:** `skyline_booking/DOCS/SECURITY_ROTATION_RUNBOOK.md` (pointer file only)

**Related:** [SECURITY_ROTATION_GUIDE.md](SECURITY_ROTATION_GUIDE.md) (overview pointer), [backend/docs/SECURITY_CHECKLIST.md](../backend/docs/SECURITY_CHECKLIST.md), [.env.example](../.env.example)

---

## 1. Secret inventory (categories — not values)

If any of these were ever committed, logged, or shared, **assume compromise** and rotate:

| Category | Typical env keys | Where it lives |
|----------|------------------|----------------|
| Django signing / JWT | `DJANGO_SECRET_KEY` | API `.env`, Docker, CI |
| Database | `POSTGRES_PASSWORD`, `POSTGRES_USER`, `POSTGRES_HOST`, `POSTGRES_PORT` | API host, Compose |
| Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, legacy `GOOGLE_OAUTH_*` | API `.env`, EAS / mobile `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` |
| Facebook OAuth | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | API `.env` |
| SendGrid | `SENDGRID_API_KEY` | API `.env` |
| SMTP / Gmail XOAUTH | `EMAIL_HOST_PASSWORD`, `GOOGLE_REFRESH_TOKEN`, `GMAIL_SMTP_OAUTH_*` | API `.env` |
| CardLock HTTP ingest | `CARDLOCK_INGEST_SECRET` | API `.env`, `website_sync` / agent config |
| CardLock MDB (optional) | `CARDLOCK_DATABASE_PASSWORD` | API `.env` (never commit) |
| Booking.com → API | `BOOKING_COM_INGEST_SECRET` | API `.env` |
| Booking.com extranet | `BOOKING_COOKIE_HEADER`, browser profile | `booking.com_scraping/.env` |
| Scraper → API | `API_BEARER_TOKEN` (must match `BOOKING_COM_INGEST_SECRET`) | `booking.com_scraping/.env` |
| Payments | `PAYMENT_GATEWAY_API_KEY`, `PAYMENT_WEBHOOK_SECRET` | API `.env` |

**Never** list live values from production, chat exports, or `settings.py` history in this document.

---

## 2. Provider-specific rotation (steps)

### 2.1 Google Cloud (OAuth client secret)

1. [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials.  
2. Reset secret or create a new OAuth client; update **Authorized JavaScript origins** and **redirect URIs** for `https://www.staylinebooking.com` (and API host if used).  
3. Update VPS `.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.  
4. Update mobile/EAS env for web client ID if applicable.  
5. Restart Gunicorn; test Google login.  
6. Revoke old client/secret after traffic is healthy.

### 2.2 Booking.com extranet

1. Operator: sign out sessions / change extranet password per your policy.  
2. On trusted host: fresh login; refresh `BOOKING_COOKIE_HEADER` in `booking.com_scraping/.env` (see [booking.com_scraping/README.md](../booking.com_scraping/README.md)).  
3. If cookies leaked, rotate **`BOOKING_COM_INGEST_SECRET`** and **`API_BEARER_TOKEN`** in the same window.

### 2.3 PostgreSQL

```sql
ALTER USER your_app_user WITH PASSWORD 'new-strong-password';
```

Update `POSTGRES_PASSWORD` in every `.env` / Compose file; restart Gunicorn and Celery. Verify: `python manage.py dbshell`.

### 2.4 SendGrid

Create new API key → update `SENDGRID_API_KEY` → restart app → delete old key in SendGrid dashboard.

### 2.5 Django `SECRET_KEY` (JWT signing)

Generate a new random string; set `DJANGO_SECRET_KEY` on the server; restart Gunicorn and Celery. **Effect:** existing JWTs and many sessions invalidate—users re-login.

### 2.6 CardLock ingest

Generate new random string; set `CARDLOCK_INGEST_SECRET` on Django and on every agent that POSTs ingest events; restart all.

---

## 3. Update `.env` on the VPS (no downtime goal)

1. Copy current `.env` to an **encrypted** backup (not Git).  
2. Edit `.env` on the server (`nano`, `vim`, or secret manager sync).  
3. Prefer **atomic** swap: write `.env.new`, `mv .env .env.bak && mv .env.new .env`.  
4. Reload workers so imports pick up env:

```bash
sudo systemctl restart gunicorn   # unit name may differ
sudo systemctl restart celery     # if separate
```

Docker:

```bash
docker compose up -d --force-recreate api worker
```

---

## 4. Verification after each rotation

| Secret type | Check |
|-------------|--------|
| DB | `python manage.py check` and `dbshell` |
| Django secret | Login + authenticated API call |
| OAuth | One full Google (and Facebook if used) sign-in |
| SendGrid | One transactional email |
| Booking ingest | Scraper or curl POST → **2xx**, not **401** |
| CardLock ingest | Agent heartbeat → **2xx** |

---

## 5. Post-rotation checklist

- [ ] Old keys revoked at provider (Google, SendGrid, etc.).  
- [ ] No secrets in Git working tree or open PRs.  
- [ ] `.env` permissions restrictive (`chmod 600` on Linux).  
- [ ] CI/CD secrets updated if pipelines deploy or test against live services.

---

**Version:** 1.0 — May 2026
