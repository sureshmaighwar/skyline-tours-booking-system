# Skyline Tours — Database Schema & Tables Setup

Is project mein **schema aur tables manually nahi banate**. Django **migrations** se sab tables automatically create hote hain. Aap sirf database create karte ho (jo aapne pgAdmin se `skyline_booking` already bana liya hai), baaki Django sambhalta hai.

---

## 1. Credentials (jo aap use kar rahe ho)

- **Username:** `postgres`  
- **Password:** `postgres`  
- **Database:** `skyline_booking`  
- **Host:** `localhost`  
- **Port:** `5432`  

Yahi values `.env` file mein honi chahiye (project root: `skyline_booking/.env`).

---

## 2. `.env` file set karo

Project root (`skyline_booking` folder) mein `.env` file honi chahiye.

1. Agar `.env` nahi hai to copy karo:
   ```powershell
   cd path/to/skyline_booking
   Copy-Item .env.example .env
   ```
2. `.env` open karo aur ye values set karo (bilkul wahi jo pgAdmin connection mein use kiye):

   ```
   POSTGRES_DB=skyline_booking
   POSTGRES_USER=postgres
   POSTGRES_PASSWORD=postgres
   POSTGRES_HOST=localhost
   POSTGRES_PORT=5432
   ```

   Baaki variables (DJANGO_SECRET_KEY, REDIS_URL, etc.) `.env.example` jaisi rehne do.

---

## 3. Schema & tables — Django migrations se

1. **Virtual environment** banao/activate karo (see [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md)).
2. **Migrate chalao** from `skyline_booking/backend`:
   ```powershell
   python manage.py migrate
   ```
   Isse `skyline_booking` database ke andar **public** schema mein saari app tables create hongi.
3. **Verify:** pgAdmin → Databases → skyline_booking → Schemas → public → Tables.

---

## 4. Migration files kahan hain?

| App         | Path (backend se)                    |
|------------|--------------------------------------|
| accounts   | `apps/accounts/migrations/`         |
| rooms      | `apps/rooms/migrations/`             |
| bookings   | `apps/bookings/migrations/`          |
| door_locks | `apps/door_locks/migrations/`        |
| payments   | `apps/payments/migrations/`          |
| maintenance| `apps/maintenance/migrations/`       |

---

## 5. Tables created by migrate

| Table name              | App / source        |
|-------------------------|---------------------|
| `accounts_user`         | accounts            |
| `rooms_room`            | rooms               |
| `bookings_booking`      | bookings            |
| `bookings_bookinghold`  | bookings            |
| `bookings_review`       | bookings            |
| `payments_payment`      | payments            |
| `maintenance_maintenanceschedule` | maintenance |
| `door_locks_doorlock`   | door_locks          |
| `django_*`, `auth_*`, `django_celery_*` | Django / Celery |

Naye tables/columns: update `backend/apps/*/models.py`, then `python manage.py makemigrations` and `python manage.py migrate`.

---

*See [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) for full setup and [../backend/README.md](../backend/README.md) for backend commands.*
