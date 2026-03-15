# Docker Hub Setup — Test aur Verify

Backend image **sainsuresh/skyline-backend** Compose mein **"web"** service ke naam se chalti hai. Isko kaise check aur test karein.

---

## 1. Backend image kahan hai / kaun sa container?

| Compose service | Image | Container name (approx) |
|-----------------|-------|--------------------------|
| **web** | sainsuresh/skyline-backend:latest | skyline_booking-web-1 |
| **celery** | sainsuresh/skyline-backend:latest | skyline_booking-celery-1 |
| **celery-beat** | sainsuresh/skyline-backend:latest | skyline_booking-celery-beat-1 |
| **db** | sainsuresh/skyline-db:latest | skyline_booking-db-1 |
| **redis** | redis:7-alpine | skyline_booking-redis-1 |

**Backend = "web" container.** Agar `web` running hai to backend chal raha hai.

---

## 2. Compose kahan se chalana hai?

**Zaroor project root se:** `skyline_booking` (jahan `docker-compose.hub.yml` aur `.env` hain).

Agar aap **backend** folder mein ho to pehle root par jao:

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
```

Phir:

```powershell
docker compose -f docker-compose.hub.yml ps
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

**Backend folder se run karna ho to** file path parent dena:

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\backend"
docker compose -f ../docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f ../docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

---

## 3. Containers start hue ya nahi — check

Project root se:

```powershell
docker compose -f docker-compose.hub.yml ps
```

Sab services "Up" ya "running" dikhni chahiye (web, db, redis, celery, celery-beat).

---

## 4. Backend / API test

**Health check (browser ya curl):**

```
http://localhost:8000/api/health/
```

Expected: `{"status":"ok","database":"ok",...}`

**PowerShell:**

```powershell
Invoke-RestMethod -Uri "http://localhost:8000/api/health/" -Method Get
```

**Admin:**

```
http://localhost:8000/admin/
```

---

## 5. Logs dekhna

```powershell
# Web (backend) logs
docker compose -f docker-compose.hub.yml logs web -f

# Sab services
docker compose -f docker-compose.hub.yml logs -f
```

---

## 6. Pehli baar: migrate + collectstatic

Project root se (`.env` set ho):

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

---

## 7. Warning: "The _zj47 variable is not set"

Yeh tab aata hai jab **.env** mein koi value **`$`** use karti hai (jaise `$_zj47`). Docker Compose `$` ko variable samajh kar substitute karta hai.

**Fix:** `.env` mein `DJANGO_SECRET_KEY` (ya jahan bhi `$` hai) ko **escape** karo — har literal `$` ke liye **`$$`** likho.

Example: agar key hai  
`6s=z9p_)7*3-p6*0bt6m5vpo*znz+q1hvl3ee*y$_zj47-_!e1`  

to .env mein likho:  
`DJANGO_SECRET_KEY=6s=z9p_)7*3-p6*0bt6m5vpo*znz+q1hvl3ee*y$$_zj47-_!e1`  

( sirf `$_zj47` ko `$$_zj47` kar diya taaki Compose use variable na samjhe. )

---

## Short checklist

| Step | Command (project root) |
|------|------------------------|
| Status | `docker compose -f docker-compose.hub.yml ps` |
| Health | Browser: http://localhost:8000/api/health/ |
| Migrate | `docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput` |
| Static | `docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput` |
| Logs | `docker compose -f docker-compose.hub.yml logs web -f` |
