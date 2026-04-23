# Thunder Client se APIs test karne ka guide

Yeh guide **backend kaise chalayein** aur **saari APIs Thunder Client se kaise test karein** (full URL, method, body, headers) step-by-step batata hai.

---

## 1. Backend kaise chalayein

### Zaroorat
- Python 3.10+ (virtualenv recommended)
- PostgreSQL running (ya `.env` mein SQLite / in-memory test DB)
- **Redis optional:** Agar Redis nahi chalana chahte to `.env` mein `USE_LOCAL_CACHE=1` set karein — cache aur throttling in-memory use karenge; Celery background tasks Redis ke bina nahi chalenge.

### Steps

1. **Terminal open karein** aur backend folder par jayein:
   ```bash
   cd E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\backend
   ```

2. **Virtual environment activate karein** (agar pehle se hai):
   ```bash
   .venv\Scripts\activate
   ```

3. **Dependencies install karein** (pehli baar):
   ```bash
   pip install -r requirements.txt
   ```

4. **Environment variables**  
   Project root par `skyline_booking\.env` file honi chahiye (e.g. `POSTGRES_*`, `DJANGO_SECRET_KEY`).  
   Tests ke liye `RUNNING_TESTS=1` ya `pytest` use hone par SQLite in-memory use hoti hai.

5. **Migrations chalaayein** (pehli baar ya model change ke baad):
   ```bash
   python manage.py migrate
   ```

6. **Server start karein**:
   ```bash
   python manage.py runserver
   ```
   Default: **http://127.0.0.1:8000** (ya http://localhost:8000).

Browser ya Thunder Client mein **Base URL** yeh rahegi: **`http://127.0.0.1:8000`**.

---

## 2. Thunder Client mein kaise test karein

- **New Request** banao.
- **Method** select karein (GET / POST / PUT / PATCH / DELETE).
- **URL** mein full path daalein, jaise: `http://127.0.0.1:8000/api/auth/login/`.
- **Body** tab: **Body** → **JSON** select karein aur JSON likhein.
- **Headers** tab: agar token chahiye to `Authorization: Bearer <access_token>` add karein.
- **Send** dabayein aur response status + body check karein.

---

## 3. Auth flow (pehle login, phir token)

Zyaada tar APIs **authenticated** hain — matlab **Bearer token** chahiye.  
Pehle **register** ya **login** karke **access** token lo, phir usko har request mein header mein do.

### Step A: Register (optional)
- **URL:** `http://127.0.0.1:8000/api/auth/register/`
- **Method:** `POST`
- **Headers:**  
  `Content-Type: application/json`
- **Body (JSON):**
  ```json
  {
    "username": "testuser",
    "email": "test@example.com",
    "password": "TestPass123!",
    "password_confirm": "TestPass123!"
  }
  ```
- Response mein `user` aata hai; email verify flow alag hai (token link se).

### Step B: Login (token lene ke liye)
- **URL:** `http://127.0.0.1:8000/api/auth/login/`
- **Method:** `POST`
- **Headers:**  
  `Content-Type: application/json`
- **Body (JSON):**
  ```json
  {
    "email": "test@example.com",
    "password": "TestPass123!"
  }
  ```
- Response example:
  ```json
  {
    "access": "eyJ0eXAiOiJKV1QiLCJhbGc...",
    "refresh": "eyJ0eXAiOiJKV1QiLCJhbGc...",
    "user": { ... }
  }
  ```
- **`access`** ko copy karke har protected request ke **Headers** mein daalein:  
  `Authorization: Bearer <access_token>`

### Step C: Refresh token (access expire ho to)
- **URL:** `http://127.0.0.1:8000/api/auth/refresh/`
- **Method:** `POST`
- **Body (JSON):**
  ```json
  { "refresh": "<refresh_token>" }
  ```
- Response: naya `access` (aur optionally refresh).

---

## 4. Saari APIs — Full URL + Method + Body/Headers

Base URL: **`http://127.0.0.1:8000`**.  
Jahan **Auth** likha hai wahan header mein `Authorization: Bearer <access>` zaroor bhejen.

---

### Auth — `/api/auth/`

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| Register | POST | `http://127.0.0.1:8000/api/auth/register/` | `{"username","email","password","password_confirm"}` |
| Login | POST | `http://127.0.0.1:8000/api/auth/login/` | `{"email","password"}` |
| Logout | POST | `http://127.0.0.1:8000/api/auth/logout/` | `{"refresh": "<refresh_token>"}` — Auth |
| Refresh token | POST | `http://127.0.0.1:8000/api/auth/refresh/` | `{"refresh": "<refresh_token>"}` |
| Me (profile) | GET | `http://127.0.0.1:8000/api/auth/me/` | — Auth |
| Me (update) | PUT | `http://127.0.0.1:8000/api/auth/me/` | `{"username","first_name","last_name",...}` — Auth |
| Change password | POST | `http://127.0.0.1:8000/api/auth/change-password/` | `{"current_password","new_password","new_password_confirm"}` — Auth |
| Verify email | POST | `http://127.0.0.1:8000/api/auth/verify-email/` | `{"token": "<verification_token>"}` |
| Forgot password | POST | `http://127.0.0.1:8000/api/auth/forgot-password/` | `{"email": "user@example.com"}` |
| Reset password confirm | POST | `http://127.0.0.1:8000/api/auth/reset-password/confirm/` | `{"token","new_password","new_password_confirm"}` |
| Google OAuth | POST | `http://127.0.0.1:8000/api/auth/google/` | Body per your frontend (e.g. `{"access_token":"..."}`) |
| Facebook OAuth | POST | `http://127.0.0.1:8000/api/auth/facebook/` | Body per your frontend |

---

### Rooms — `/api/rooms/`

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| List rooms | GET | `http://127.0.0.1:8000/api/rooms/` | Query: `?room_type=1&price_min=100&price_max=500` — Auth |
| Room detail | GET | `http://127.0.0.1:8000/api/rooms/<uuid>/` | Replace `<uuid>` with room UUID — Auth |
| Room availability | GET/POST | `http://127.0.0.1:8000/api/rooms/<uuid>/availability/` | Query/body: dates — Auth |
| Availability check (bulk) | GET | `http://127.0.0.1:8000/api/rooms/availability-check/` | `?check_in=2025-03-01&check_out=2025-03-03` or `?availability_date=2025-03-01` — Auth |
| Featured rooms | GET | `http://127.0.0.1:8000/api/rooms/featured/` | — Auth |
| Room types list | GET | `http://127.0.0.1:8000/api/rooms/types/` | — Auth |
| Amenities list | GET | `http://127.0.0.1:8000/api/rooms/amenities/` | — Auth |

---

### Reservations — `/api/reservations/`

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| List my reservations | GET | `http://127.0.0.1:8000/api/reservations/` | — Auth |
| Create reservation | POST | `http://127.0.0.1:8000/api/reservations/` | Body per `ReservationCreateSerializer` / guest serializer — Auth optional for guest flow |
| Quick create | POST | `http://127.0.0.1:8000/api/reservations/create/` | Body per `ReservationQuickCreateSerializer` |
| Reservation detail | GET | `http://127.0.0.1:8000/api/reservations/<pk>/` | Integer reservation **pk** — Auth |
| Cancel | POST | `http://127.0.0.1:8000/api/reservations/<pk>/cancel/` | — Auth |
| Invoice | GET | `http://127.0.0.1:8000/api/reservations/<pk>/invoice/` | — Auth |
| Holds list | GET | `http://127.0.0.1:8000/api/reservations/holds/` | — Auth |
| Create hold | POST | `http://127.0.0.1:8000/api/reservations/holds/` | Body per serializer — Auth |
| Reviews list | GET | `http://127.0.0.1:8000/api/reservations/reviews/` | — Auth |
| Create review | POST | `http://127.0.0.1:8000/api/reservations/reviews/` | `{"reservation_id":<pk>,"rating":5,"comment":"Great stay"}` — Auth |

---

### Door locks — `/api/locks/`

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| List locks | GET | `http://127.0.0.1:8000/api/locks/` | Lock-admin only |
| Unlock | POST | `http://127.0.0.1:8000/api/locks/<pk>/unlock/` | `{}` — Auth; `pk` = `DoorLock.id`; user must pass `user_can_access_lock` |
| Lock | POST | `http://127.0.0.1:8000/api/locks/<pk>/lock/` | `{}` — Auth |
| Lock status | GET | `http://127.0.0.1:8000/api/locks/<pk>/status/` | — Auth |
| Card register | POST | `http://127.0.0.1:8000/api/locks/<pk>/card/` | Body per serializer — lock admin |
| Card remove | POST | `http://127.0.0.1:8000/api/locks/<pk>/card/remove/` | `{"card_id":"..."}` — lock admin |
| Access logs | GET | `http://127.0.0.1:8000/api/locks/<pk>/access_logs/` | — Auth |
| Generate temp code | POST | `http://127.0.0.1:8000/api/locks/<pk>/generate-code/` | Optional: `{"duration_minutes":60}` — Auth |

---

### Payments / transactions — `/api/transactions/`

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| Ledger payment | POST | `http://127.0.0.1:8000/api/transactions/create/` | `CreateLedgerPaymentSerializer` fields (e.g. `reservation_id`, `amount`, …) — Auth |
| List payments | GET | `http://127.0.0.1:8000/api/transactions/payments/` | — Auth |
| Gateway create | POST | `http://127.0.0.1:8000/api/transactions/payments/create/` | `{"reservation_id":1,"callback_url":"...","payment_method":"credit_card"}` — Auth |
| Payment detail | GET | `http://127.0.0.1:8000/api/transactions/payments/<uuid>/` | Payment **uuid** — Auth |
| Verify | POST | `http://127.0.0.1:8000/api/transactions/payments/<uuid>/verify/` | — Auth |
| Refund | POST | `http://127.0.0.1:8000/api/transactions/payments/<uuid>/refund/` | Optional: `{"amount":"50.00"}` — Auth |
| Webhook (gateway) | POST | `http://127.0.0.1:8000/api/transactions/webhook/` | Gateway-specific body + signature header; usually no Bearer token |

---

### Maintenance — `/api/maintenance/`

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| List schedules | GET | `http://127.0.0.1:8000/api/maintenance/` | — Auth |
| Create | POST | `http://127.0.0.1:8000/api/maintenance/` | Body per serializer — Auth |
| Detail / Update / Delete | GET/PUT/PATCH/DELETE | `http://127.0.0.1:8000/api/maintenance/<pk>/` | Integer id — Auth |

---

### Admin — `/api/admin/` (staff/superuser)

| API | Method | Full URL | Body / Notes |
|-----|--------|----------|--------------|
| Dashboard stats | GET | `http://127.0.0.1:8000/api/admin/stats/` | — Auth (staff) |
| Bookings trend | GET | `http://127.0.0.1:8000/api/admin/stats/bookings-trend/` | — Auth |
| Revenue trend | GET | `http://127.0.0.1:8000/api/admin/stats/revenue-trend/` | — Auth |
| Occupancy rate | GET | `http://127.0.0.1:8000/api/admin/stats/occupancy-rate/` | — Auth |
| Today stats | GET | `http://127.0.0.1:8000/api/admin/stats/today/` | — Auth |
| Admin bookings | GET | `http://127.0.0.1:8000/api/admin/bookings/` | — Auth |
| Booking status update | PUT | `http://127.0.0.1:8000/api/admin/bookings/<id>/status/` | — Auth |
| Refund | POST | `http://127.0.0.1:8000/api/admin/bookings/<id>/refund/` | — Auth |
| Export | GET | `http://127.0.0.1:8000/api/admin/bookings/export/` | — Auth |
| Admin rooms | GET | `http://127.0.0.1:8000/api/admin/rooms/` | — Auth |
| Room status | PUT | `http://127.0.0.1:8000/api/admin/rooms/<id>/status/` | — Auth |
| Bulk update rooms | POST | `http://127.0.0.1:8000/api/admin/rooms/bulk-update/` | — Auth |
| Room maintenance | POST | `http://127.0.0.1:8000/api/admin/rooms/<id>/maintenance/` | — Auth |
| Admin customers | GET | `http://127.0.0.1:8000/api/admin/customers/` | — Auth |
| User role | PUT | `http://127.0.0.1:8000/api/admin/customers/<id>/role/` | — Auth |
| Block user | POST | `http://127.0.0.1:8000/api/admin/customers/<id>/block/` | — Auth |
| Unblock user | DELETE | `http://127.0.0.1:8000/api/admin/customers/<id>/block/` | — Auth |
| Reports revenue | GET | `http://127.0.0.1:8000/api/admin/reports/revenue/` | — Auth |
| Reports occupancy | GET | `http://127.0.0.1:8000/api/admin/reports/occupancy/` | — Auth |
| Export reports | POST | `http://127.0.0.1:8000/api/admin/reports/export/` | — Auth |
| Settings | GET/PUT | `http://127.0.0.1:8000/api/admin/settings/` | — Auth |

---

## 5. Thunder Client mein ek request ka example

1. **Login:**  
   - Method: `POST`  
   - URL: `http://127.0.0.1:8000/api/auth/login/`  
   - Body → JSON: `{"email":"test@example.com","password":"TestPass123!"}`  
   - Send → response se `access` copy karein.

2. **Rooms list (protected):**  
   - Method: `GET`  
   - URL: `http://127.0.0.1:8000/api/rooms/`  
   - Headers: `Authorization: Bearer <paste_access_here>`  
   - Send → 200 + JSON list.

3. **Create reservation:**  
   - Method: `POST`  
   - URL: `http://127.0.0.1:8000/api/reservations/`  
   - Headers: `Authorization: Bearer <access>`, `Content-Type: application/json`  
   - Body: match your serializer (e.g. room + dates + `guest_count`)  
   - Send → 201 + reservation object.

---

## 6. Common responses

- **200** — OK (GET/PUT/PATCH)
- **201** — Created (POST create)
- **204** — No Content (DELETE / kuch actions)
- **400** — Bad Request (validation errors; body mein `detail` ya field errors)
- **401** — Unauthorized (token missing/invalid)
- **403** — Forbidden (permission nahi)
- **404** — Not Found (resource UUID galat ya delete ho chuka)
- **429** — Too Many Requests (throttle)

Agar koi API ka exact request body ya query params chahiye ho to us API ke serializer/views dekh sakte hain; yahan sab common URLs aur methods diye gaye hain taake aap Thunder Client se poora flow test kar saken.
