# Migration verification (prompt_10)

## 1. ORM + schema check

From `skyline_booking/backend` (recommended — avoids path issues):

```bash
python manage.py verify_migration
```

Or run the script directly:

```bash
python scripts/verify_migration.py
```

Optional:

- `VERIFY_STRICT_COUNTS=0` — print counts but do not fail if below minima.
- `VERIFY_SKIP_PG_META=1` — skip `pg_indexes` / trigger listing.

## 2. API smoke tests (curl)

Start the server, then replace `YOUR_TOKEN` with the `access` value from login.

**Login** (seed admin):

```bash
curl -s -X POST http://localhost:8000/api/auth/login/ ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"admin@stayline.com\",\"password\":\"Stayline@2026!\"}"
```

**List rooms** (public list often works without auth; if your deployment requires JWT, add the header):

```bash
curl -s -X GET "http://localhost:8000/api/rooms/"
```

**Create reservation** (quick create — authenticated; adjust dates to future dates):

```bash
curl -s -X POST http://localhost:8000/api/reservations/create/ ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer YOUR_TOKEN" ^
  -d "{\"room_id\":1,\"check_in\":\"2026-05-01\",\"check_out\":\"2026-05-03\",\"total_payment\":\"500.00\"}"
```

**List reservations**:

```bash
curl -s -X GET "http://localhost:8000/api/reservations/" ^
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Record ledger payment** — endpoint is under **transactions**, not `payments`:

```bash
curl -s -X POST http://localhost:8000/api/transactions/create/ ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer YOUR_TOKEN" ^
  -d "{\"reservation_id\":1,\"amount\":\"200.00\",\"payment_method\":\"Credit Card\",\"transaction_source_id\":4}"
```

## 3. Timing (curl format file)

On Windows (Git Bash or WSL), from `backend/scripts`:

```bash
curl -w "@curl-format.txt" -o /dev/null -s "http://localhost:8000/api/rooms/" -H "Authorization: Bearer YOUR_TOKEN"
```

Adjust URL/output path for PowerShell if needed.

## 4. Frontend

Manually exercise: login, register, room listing, booking/checkout, profile, and any payment UI that calls `POST /api/transactions/create/`.

## 5. Automated tests

```bash
cd skyline_booking/backend
pytest
```

Performance (&lt;500 ms) depends on host, DB latency, and DEBUG; measure with the curl timing block above on your target environment.
