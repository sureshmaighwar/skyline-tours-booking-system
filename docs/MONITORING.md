# Monitoring — Skyline Tours Room Booking

Health checks, metrics, logging, and error tracking for the backend.

---

## 1. Health check endpoint

**GET /api/health/**

- No authentication.
- Returns 200 if the app and database are OK, 503 if the DB is unreachable.
- Use for load balancers, Kubernetes liveness/readiness, and deployment health checks.

**Example response (200):**

```json
{
  "status": "ok",
  "database": "ok",
  "timestamp": +201221232504.123
}
```

**Example response (503):**

```json
{
  "status": "degraded",
  "database": "error",
  "timestamp": +201221232504.123
}
```

---

## 2. Prometheus metrics

**GET /metrics**

- Plain-text Prometheus exposition format.
- Exposes app info and Django `DEBUG` flag. Extend as needed (e.g. request counts via middleware or django-prometheus).
- Restrict access in production (Nginx allowlist, auth, or firewall) so only your Prometheus server can scrape it.

**Example:**

```
# HELP skyline_app_info Application version info
# TYPE skyline_app_info gauge
skyline_app_info{version="2.2"} 1
# HELP skyline_debug Django DEBUG flag
# TYPE skyline_debug gauge
skyline_debug 0
```

---

## 3. Log aggregation (ELK or similar)

- **Stdout:** Gunicorn and Django log to stdout; Docker captures this. Use a logging driver (e.g. `json-file`) and forward to a central system (Elasticsearch, Loki, CloudWatch, etc.).
- **Request/security loggers:** Configured in `config.settings` under `LOGGING`; ensure they go to a handler that your log pipeline ingests.

**Docker Compose (example — CloudWatch or syslog):**

```yaml
web:
  logging:
    driver: "json-file"
    options:
      max-size: "10m"
      max-file: "3"
```

Then use an agent (Fluentd, Filebeat, etc.) to read from the Docker socket or log files and send to ELK/CloudWatch.

---

## 4. Error tracking (Sentry)

1. Create a project at [sentry.io](https://sentry.io) and get the DSN.
2. Install: `pip install sentry-sdk`
3. In `config/settings.py` (or a separate `sentry.py`):

```python
import os
import sentry_sdk
from sentry_sdk.integrations.django import DjangoIntegration

if os.environ.get("SENTRY_DSN"):
    sentry_sdk.init(
        dsn=os.environ["SENTRY_DSN"],
        environment=os.environ.get("SENTRY_ENVIRONMENT", "production"),
        integrations=[DjangoIntegration()],
        traces_sample_rate=0.1,
        send_default_pii=False,
    )
```

4. Set in `.env.production`: `SENTRY_DSN=...`, `SENTRY_ENVIRONMENT=production`.

---

## 5. Alerts

- **Health:** Alert if `/api/health/` returns non-200 for 2–3 consecutive checks (e.g. every 1 min).
- **Metrics:** Alert on high 5xx rate, high latency, or low disk space.
- **Sentry:** Alert on new issues or spike in event count.
- **Backups:** Alert if the latest backup is older than 25 hours or restore test fails.

---

## 6. Nginx and rate limiting

- Nginx config applies rate limiting (e.g. `limit_req zone=general burst=50`).
- `/api/health/` and `/metrics` are excluded from aggressive limiting so health checks and scraping stay reliable.

---

See also: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [BACKUP_RESTORE.md](BACKUP_RESTORE.md).
