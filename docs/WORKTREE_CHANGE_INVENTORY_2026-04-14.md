# Working tree change inventory (reference)

This file summarizes **typical categories of uncommitted changes** seen during active development (April 2026). It is **not** a substitute for `git status`; use it to plan commits and documentation updates.

Run from **`skyline_booking/`**:

```bash
node scripts/git-exec.mjs status
```

---

## 1. Backend — `backend/`

| Area | Examples |
|------|----------|
| **Accounts** | `apps/accounts/models.py`, `serializers.py`, `views.py`, `urls.py`, `tasks.py`, tests, migrations (e.g. product announcement opt-in) |
| **Admin** | `apps/admin/views.py`, `serializers.py`, `urls.py`, `filters.py`, `system_health.py`, reservation tests |
| **Bookings** | `apps/bookings/serializers.py`, `views.py` |
| **Rooms** | `apps/rooms/models.py`, `internal_alerts.py` |
| **Contact** | `apps/contact/services.py`, `views.py` |
| **Emails** | `apps/emails/services.py`, `tasks.py`, templates (`base_email.html`, booking/payment/welcome/verification/product templates), `smtp_oauth2.py`, static assets, tests |
| **Config** | `config/settings.py`, root `.env.example` |

---

## 2. Mobile — `mobile/`

| Area | Examples |
|------|----------|
| **App shell** | `app/_layout.tsx`, `app/+html.tsx`, `(auth)/`, `(admin)/` routes |
| **Admin** | Door locks, reservations, users, reports, layout, header / drawer |
| **Services** | `src/services/api.ts`, `auth.service.ts`, `oauth.service.ts`, `admin.service.ts` |
| **UI / brand** | `AdminHeader`, `Footer`, `HeroSection`, reservation modals/cards |
| **i18n** | `src/i18n/locales/en|ar|ur/translation.json` |
| **Tooling** | `package.json`, `app.json`, `scripts/start-web.js`, `WebTailwindStyles`, `brandAssets`, `public/` |

---

## 3. Documentation — `docs/`, `backend/docs/`

| Area | Examples |
|------|----------|
| **Product docs** | `EMAIL_NOTIFICATIONS.md`, `REDIS_SETUP_WINDOWS.md`, `DOOR_LOCK_AUTO_SYNC.md` |
| **Root templates** | `.env.example`, `mobile/.env.example` |

---

## 4. Untracked assets (examples)

New files may include: email templates, migration files, admin tests, mobile `public/` or `assets/images/`, scripts such as `ensure-brand-assets.cjs`. Add only what should be versioned; keep secrets and local `.env` out of Git.

---

## 5. Commit strategy

Prefer **logical commits** (one theme per commit), for example:

- `feat(backend): …` — accounts + email + contact
- `feat(mobile): …` — admin UI + i18n + API client
- `docs: …` — documentation and env examples
- `test(backend): …` — new or updated tests

See [GIT_PUSH_GUIDE.md](GIT_PUSH_GUIDE.md) and [COMMIT_MANIFEST_2026-04-14.md](COMMIT_MANIFEST_2026-04-14.md).

---

*Reference date: 2026-04-14.*
