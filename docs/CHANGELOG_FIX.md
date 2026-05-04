# Changelog — security and configuration fixes

Short log of **security-relevant** fixes (newest first). Feature work belongs in `CHANGELOG_2026-03.md` or commit messages.

## 2026-05 — Credential handling and rotation docs

| Area | Change |
|------|--------|
| Django `settings.py` | `DJANGO_SECRET_KEY` required when `DEBUG=False`; `POSTGRES_PASSWORD` required in production; `ALLOWED_HOSTS` / `DJANGO_ALLOWED_HOSTS` required when `DEBUG=False`; removed hardcoded CardLock DB password default. |
| `cardlock_mdb_poll.py` | CardLock MDB password fallback no longer uses a vendor default string. |
| Documentation | Added `docs/SECURITY_ROTATION_RUNBOOK.md` (canonical rotation steps); `SECURITY_ROTATION_GUIDE.md` points to it. |
| `backend/.env.example` | Pointer to root `.env.example` + production checklist (placeholders only). |
| `.gitignore` | `secrets/`, `*.pem`, `*.crt` patterns. |

**Verify after deploy:** `DJANGO_DEBUG=False` → set `DJANGO_SECRET_KEY`, `ALLOWED_HOSTS`, `POSTGRES_PASSWORD` on the server before restarting Gunicorn.
