# Redis setup guide (Windows)

Yeh guide Windows par Redis install aur run karne ka tareeqa batati hai, taake aap Skyline backend ko Redis ke sath use kar saken (cache, throttling, Celery).

---

## Option 1: Docker se Redis (recommended – sabse aasaan)

Agar aapke paas **Docker Desktop** hai:

### 1. Redis container chalao
```powershell
docker run -d --name redis-skyline -p 6379:6379 redis:7-alpine
```

### 2. Check karo Redis chal raha hai
```powershell
docker ps
```
`redis-skyline` container "Up" dikhna chahiye.

### 3. Test (optional)
```powershell
docker exec -it redis-skyline redis-cli ping
```
Reply: `PONG`

### 4. Backend ke liye .env
`.env` mein ensure karo:
```env
REDIS_URL=redis://localhost:6379/0
CELERY_BROKER_URL=redis://localhost:6379/1
CELERY_RESULT_BACKEND=redis://localhost:6379/2
```
Aur **USE_LOCAL_CACHE** hata do ya comment karo (ya `USE_LOCAL_CACHE=0`).

### 5. Server restart
```powershell
cd E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\backend
.venv\Scripts\activate
python manage.py runserver
```

---

## Option 2: WSL (Windows Subsystem for Linux)

Agar WSL install hai:

### 1. WSL open karo
```powershell
wsl
```

### 2. Redis install karo (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install redis-server -y
```

### 3. Redis start karo
```bash
sudo service redis-server start
```

### 4. Check
```bash
redis-cli ping
```
Reply: `PONG`

### 5. Windows se connect
Windows par Django localhost:6379 use karega; WSL2 mein Redis by default localhost par listen karta hai, so same machine se `localhost:6379` kaam karna chahiye. Agar nahi chale to WSL ke andar `redis-server` ko `bind 0.0.0.0` se start karo (ya WSL IP use karo).

`.env` same rahega: `REDIS_URL=redis://localhost:6379/0` (aur USE_LOCAL_CACHE off).

---

## Option 3: Memurai (Redis-compatible, native Windows)

Redis ka official Windows build nahi hai; **Memurai** Redis-compatible hai aur Windows par chalता hai.

### 1. Download
- Site: https://www.memurai.com/
- "Get Memurai Developer" / free version download karo.

### 2. Install
- Installer chalao, default options se install karo.
- Service ke through start ho sakta hai (Windows Service).

### 3. Port
- Default port **6379** (Redis jaisa).
- `.env` mein: `REDIS_URL=redis://localhost:6379/0`

### 4. Check
PowerShell:
```powershell
# Agar redis-cli/memurai-cli path pe hai
memurai-cli ping
```
Ya koi Redis CLI client se `localhost 6379` connect karke `PING` bhejo.

---

## Option 4: Chocolatey se Redis (Windows)

Chocolatey use karte ho to:

```powershell
choco install redis-64
```

Install ke baad Redis service start ho sakti hai; nahi to:

```powershell
redis-server
```

(Is option mein Windows native Redis package use hota hai; version/availability Chocolatey par depend karti hai.)

---

## .env summary

| Scenario              | REDIS_URL              | USE_LOCAL_CACHE |
|-----------------------|------------------------|-----------------|
| Redis use karna hai   | `redis://localhost:6379/0` | Hata do ya `0`  |
| Redis nahi chalana   | (kuch bhi)             | `1`             |

Redis **chal raha ho** to `USE_LOCAL_CACHE` hata do (ya `0`) taake cache + Celery Redis use karein.

---

## Troubleshooting

### "Connection refused" / Error 10061
- Redis process chal raha hai? (Docker: `docker ps`, WSL: `sudo service redis-server status`, Memurai: Services mein check karo.)
- Port 6379 open hai? Firewall 6379 block to nahi kar raha?
- `.env` mein `REDIS_URL=redis://localhost:6379/0` sahi hai?

### Docker container roko / dubara chalao
```powershell
docker stop redis-skyline
docker start redis-skyline
```

### Redis data clear karna (development)
```powershell
docker exec -it redis-skyline redis-cli FLUSHALL
```
(WSL/Memurai par bhi `redis-cli` se `FLUSHALL` chala sakte ho.)

---

## Short recommendation

- **Docker hai** → Option 1 use karo (ek command se Redis start).
- **Docker nahi, WSL hai** → Option 2.
- **Sirf Windows, no Docker/WSL** → Option 3 (Memurai).

Redis chalne ke baad `.env` se `USE_LOCAL_CACHE` off karo aur backend restart karo; phir cache aur Celery dono Redis use karenge.
