# Apna Backend Image Build karke Docker Hub par Push

Yeh steps follow karo taaki **apna** backend image (`sainsuresh/skyline-backend`) ban jaye aur Docker Hub par push ho jaye.

---

## 1. Docker Hub login

PowerShell ya CMD mein:

```powershell
docker login -u sainsuresh
```

Password ya Access Token daalo (Docker Hub → Account Settings → Security → New Access Token).

---

## 2. Backend image build (apna image)

Project root se (`skyline_booking` folder):

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking"

docker build -t sainsuresh/skyline-backend:latest ./backend
```

Yeh **sainsuresh/skyline-backend:latest** image banata hai (Django + Gunicorn + wait-for-it, health check).

---

## 3. DB image build

```powershell
docker build -t sainsuresh/skyline-db:latest ./docker/db
```

Yeh **sainsuresh/skyline-db:latest** (PostgreSQL 15) banata hai.

---

## 4. Docker Hub par push

```powershell
docker push sainsuresh/skyline-backend:latest
docker push sainsuresh/skyline-db:latest
```

---

## 5. Ek saath run karne ke liye (script)

Project root par **build-and-push-dockerhub.cmd** chalao:

```powershell
.\build-and-push-dockerhub.cmd
```

Yeh script: login → backend build → db build → dono push.

---

## 6. Push ke baad local par chalana (Hub images se)

Ab **apne Hub images** se stack chala sakte ho (local build nahi):

```powershell
docker compose -f docker-compose.hub.yml pull
docker compose -f docker-compose.hub.yml up -d
```

Pehli baar migrate + static:

```powershell
docker compose -f docker-compose.hub.yml exec web python manage.py migrate --noinput
docker compose -f docker-compose.hub.yml exec web python manage.py collectstatic --noinput
```

---

## Agar "image already exists" / build fail ho

Purani Compose image ko hatao aur phir apna image build karo:

```powershell
docker rmi skyline_booking-web:latest 2>$null
docker rmi skyline_booking-celery:latest 2>$null
docker rmi skyline_booking-celery-beat:latest 2>$null
docker build -t sainsuresh/skyline-backend:latest ./backend
```

---

**Short summary:**  
Apna backend image = `docker build -t sainsuresh/skyline-backend:latest ./backend`  
Push = `docker push sainsuresh/skyline-backend:latest`  
Chalana = `docker compose -f docker-compose.hub.yml up -d`
