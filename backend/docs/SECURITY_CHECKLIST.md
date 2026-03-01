# Security Checklist

Use this checklist before deploying to production and for periodic security reviews.

## Pre-deployment

- [ ] **Dependencies**
  - All dependencies updated (`pip list --outdated`, review and test).
  - No known vulnerabilities in pinned versions (`pip audit` or similar).

- [ ] **Security headers**
  - Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, X-XSS-Protection, Referrer-Policy configured (see `config/security_middleware.py`).
  - In production: Strict-Transport-Security (HSTS) enabled via `config/settings.py` when `DEBUG=False`.

- [ ] **SSL/TLS**
  - SSL certificate installed and valid for production domain.
  - TLS 1.3 preferred; HTTPS only in production.

- [ ] **Rate limiting**
  - Throttling active: public 100/15min, authenticated 1000/15min, lock control 10/min, password reset 5/min (see `apps/core/throttling.py`, `apps/accounts/throttling.py`).
  - Lock unlock/lock views use `LockControlThrottle`.

- [ ] **Backups**
  - Database backups configured and tested (restore drill).
  - Backup retention and off-site copy defined.

- [ ] **Admin and secrets**
  - Admin/superuser passwords changed from any defaults.
  - `DJANGO_SECRET_KEY`, DB credentials, and all secrets from environment variables (no hardcoding).
  - `PAYMENT_WEBHOOK_SECRET` and `PAYMENT_WEBHOOK_API_KEY` set in production if using payment webhooks.

- [ ] **Debug and error pages**
  - `DEBUG=False` in production (`DJANGO_DEBUG` not set or `false`).
  - Custom 404/500 templates or handler so stack traces are never shown to users.

## Configuration

- [ ] **CORS and CSRF**
  - `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` set from `.env` for your frontend/origins.
  - `CORS_ALLOW_CREDENTIALS = True` only if the frontend sends credentials.

- [ ] **Cookies**
  - Session and CSRF cookies: `HttpOnly`, `Secure` in production, `SameSite=Lax` (or `Strict` as needed).

- [ ] **Logging**
  - Request and security loggers configured (`request`, `security`); INFO in production, DEBUG only in development.
  - Failed login attempts and security events logged; audit trail for sensitive admin actions.

## API and webhooks

- [ ] **Payment webhook**
  - `PAYMENT_WEBHOOK_SECRET` set; gateway sends `X-Webhook-Signature: sha256=<hmac_hex>` of request body.
  - Optional: `PAYMENT_WEBHOOK_API_KEY` and `X-API-Key` for webhook caller.

- [ ] **PCI DSS**
  - No card data stored; use gateway tokenization/redirect only.

- [ ] **Idempotency**
  - Payment retries use idempotency (e.g. `Idempotency-Key` header or transaction_id) where supported by gateway.

## Ongoing

- [ ] Monitor logs and alerts for failed logins, 4xx/5xx spikes, and security events.
- [ ] Rotate secrets and API keys periodically; revoke on compromise.
- [ ] Re-run this checklist after major changes and at least quarterly.
