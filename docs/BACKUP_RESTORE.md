# Backup and Restore — Skyline Tours Room Booking

Procedures for database and media backups, S3 retention, and restore.

---

## 1. Database backup

**Script (recommended):** From project root, with `.env` (or env vars) set:

```bash
./scripts/backup.sh
```

- Backs up PostgreSQL to `./backups/skyline_booking_YYYYMMDD_HHMMSS.sql.gz`.
- If `S3_BACKUP_BUCKET` is set, uploads the file to `s3://$S3_BACKUP_BUCKET/db/`.

**Manual:**

```bash
PGPASSWORD=$POSTGRES_PASSWORD pg_dump -h $POSTGRES_HOST -U $POSTGRES_USER -d $POSTGRES_DB --no-owner --no-acl | gzip > backup_$(date +%Y%m%d_%H%M%S).sql.gz
```

**Inside Docker:**

```bash
docker compose exec db pg_dump -U postgres skyline_booking --no-owner --no-acl | gzip > backup_$(date +%Y%m%d_%H%M%S).sql.gz
```

---

## 2. Backup strategy

| What | Frequency | Retention | Location |
|------|-----------|-----------|----------|
| Database | Hourly (cron) | 7 days | S3 or local `backups/` |
| Media files | Daily sync | 30 days | S3 bucket |
| Configuration | On change | — | Git |

**Cron example (hourly DB backup to S3):**

```bash
0 * * * * cd /opt/skyline-booking && S3_BACKUP_BUCKET=your-bucket ./scripts/backup.sh >> /var/log/skyline-backup.log 2>&1
```

---

## 3. Database restore

**WARNING:** Restore overwrites the current database. Use only when intentional.

**From local file:**

```bash
./scripts/restore.sh ./backups/skyline_booking_20250101_120000.sql.gz
```

**From S3:**

```bash
./scripts/restore.sh s3://your-bucket/db/skyline_booking_20250101_120000.sql.gz
```

The script will prompt for confirmation, then drop/recreate the DB and load the dump.

**Manual (inside Docker):**

```bash
gunzip -c backup.sql.gz | docker compose exec -T db psql -U postgres -d skyline_booking -q
```

---

## 4. Media files backup

Sync media to S3 (e.g. daily):

```bash
aws s3 sync ./backend/media s3://your-bucket/media/ --delete
```

Or mount S3 (e.g. s3fs) and store media there so no separate sync is needed.

---

## 5. Backup verification

- **Monthly:** Restore the latest backup to a staging DB and run a quick smoke test (login, list bookings).
- Document the test in a runbook and alert if restore or smoke test fails.

---

## 6. Required env for S3 backups

For `backup.sh` to upload to S3:

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_DEFAULT_REGION` (optional)
- `S3_BACKUP_BUCKET`

Set in `.env` or in the cron environment.

---

See also: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [MONITORING.md](MONITORING.md).
