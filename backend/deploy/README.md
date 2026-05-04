# VPS: Nginx + Gunicorn (unix socket)

Use this layout when Django runs behind Nginx on a VPS (e.g. Stayline at `/var/www/stayline/skyline_booking`).

## 1. Environment (`skyline_booking/.env` on the server)

Set at minimum:

```env
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=...
ALLOWED_HOSTS=staylinebooking.com,www.staylinebooking.com
TRUST_BEHIND_PROXY=1
CSRF_TRUSTED_ORIGINS=https://staylinebooking.com,https://www.staylinebooking.com
CORS_ALLOWED_ORIGINS=https://your-frontend-origin
FRONTEND_URL=https://your-frontend-origin
PAYMENT_CALLBACK_BASE_URL=https://staylinebooking.com
POSTGRES_HOST=...
```

`TRUST_BEHIND_PROXY=1` turns on `SECURE_PROXY_SSL_HEADER` and `USE_X_FORWARDED_HOST` in Django so HTTPS and the browser `Host` match what Nginx sends.

With `TRUST_BEHIND_PROXY=1`, `SECURE_SSL_REDIRECT` defaults to off in Django (Nginx should redirect HTTP → HTTPS). To force Django-level redirects instead, set `SECURE_SSL_REDIRECT=true` explicitly.

## 2. Socket directory and permissions

Gunicorn creates `gunicorn.sock` in the directory you pass to `--bind`. That directory must be writable by the Gunicorn user **before** the file exists:

```bash
sudo mkdir -p /var/www/stayline/skyline_booking/backend/logs
sudo chown -R stayline:www-data /var/www/stayline/skyline_booking/backend
sudo chmod 750 /var/www/stayline/skyline_booking/backend
```

After the service runs once, if the socket is not group-readable for Nginx:

```bash
sudo chown stayline:www-data /var/www/stayline/skyline_booking/backend/gunicorn.sock
sudo chmod 660 /var/www/stayline/skyline_booking/backend/gunicorn.sock
```

Ensure the socket is `660` with group `www-data` (as above), or add the app user to `www-data` once: `sudo usermod -aG www-data stayline` (then log out/in).

## 3. Nginx

Copy `nginx-stayline.conf.example` to `sites-available`, adjust `server_name` and paths, then:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

The example includes `X-Forwarded-Proto` and `Host`; without them you often see **403 CSRF** or wrong redirects.

## 4. systemd (fixes “Unit not found” + missing `gunicorn.sock`)

If `systemctl start stayline-gunicorn` says **Unit not found**, the service file was never installed. On the VPS (as root), after uploading the repo:

```bash
chmod +x /var/www/stayline/skyline_booking/backend/deploy/install_stayline_gunicorn.sh
sudo /var/www/stayline/skyline_booking/backend/deploy/install_stayline_gunicorn.sh
```

Or manually:

```bash
sudo cp /var/www/stayline/skyline_booking/backend/deploy/stayline-gunicorn.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now stayline-gunicorn
sudo journalctl -u stayline-gunicorn -f
```

Copy `gunicorn.service.example` only if you need a template to edit paths by hand.

## 5. Migrations and static files

```bash
cd /var/www/stayline/skyline_booking/backend
source .venv/bin/activate
python manage.py migrate
python manage.py collectstatic --noinput
python manage.py check --deploy
```

## 6. 502 troubleshooting

- `journalctl -u stayline-gunicorn` — crash on import, DB, missing `.env`.
- `/var/log/nginx/stayline_error.log` — “Permission denied” on socket → fix ownership/chmod on socket and parent directory.
- Nginx `upstream` path must exactly match Gunicorn `--bind unix:...`.
