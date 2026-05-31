#!/usr/bin/env bash
# One-time emergency fix on VPS (run as root). Safe to paste entire block in PuTTY.
# Fixes: duplicate nginx site + /api 502 + missing SSL in staylinebooking config.
set -euo pipefail

ROOT="/var/www/stayline/skyline_booking"
SITE="/etc/nginx/sites-available/staylinebooking"
ENABLED="/etc/nginx/sites-enabled/staylinebooking"
SOCK="$ROOT/backend/gunicorn.sock"

echo "[1/5] Disable old duplicate site: sites-enabled/stayline"
rm -f /etc/nginx/sites-enabled/stayline

echo "[2/5] Write nginx config with SSL + gunicorn unix socket"
cp -a "$SITE" "${SITE}.bak.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
cat > "$SITE" <<'NGINX_EOF'
upstream stayline_gunicorn {
    server unix:/var/www/stayline/skyline_booking/backend/gunicorn.sock fail_timeout=0;
}

server {
    listen 80;
    listen [::]:80;
    server_name staylinebooking.com www.staylinebooking.com;

    client_max_body_size 50M;
    access_log /var/log/nginx/stayline_access.log;
    error_log /var/log/nginx/stayline_error.log warn;

    root /var/www/stayline/skyline_booking/mobile/dist;
    index index.html;

    location /static/ {
        alias /var/www/stayline/skyline_booking/backend/staticfiles/;
        expires 30d;
    }

    location /media/ {
        alias /var/www/stayline/skyline_booking/backend/media/;
        expires 7d;
    }

    location /api/ {
        proxy_pass http://stayline_gunicorn;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }

    location /admin/ {
        proxy_pass http://stayline_gunicorn;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name staylinebooking.com www.staylinebooking.com;

    ssl_certificate /etc/letsencrypt/live/staylinebooking.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/staylinebooking.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    client_max_body_size 50M;
    access_log /var/log/nginx/stayline_access.log;
    error_log /var/log/nginx/stayline_error.log warn;

    root /var/www/stayline/skyline_booking/mobile/dist;
    index index.html;

    location /static/ {
        alias /var/www/stayline/skyline_booking/backend/staticfiles/;
        expires 30d;
    }

    location /media/ {
        alias /var/www/stayline/skyline_booking/backend/media/;
        expires 7d;
    }

    location /api/ {
        proxy_pass http://stayline_gunicorn;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }

    location /admin/ {
        proxy_pass http://stayline_gunicorn;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX_EOF

ln -sf "$SITE" "$ENABLED"

echo "[3/5] Gunicorn socket permissions for nginx (www-data)"
if [ -S "$SOCK" ]; then
  chown stayline:www-data "$SOCK"
  chmod 660 "$SOCK"
fi

echo "[4/5] Fix deploy sudoers (nginx path /usr/sbin/nginx)"
cat > /etc/sudoers.d/deploy <<'SUDOERS_EOF'
Defaults:deploy !requiretty

deploy ALL=(stayline) NOPASSWD: ALL
deploy ALL=(postgres) NOPASSWD: /usr/bin/psql
deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart stayline-gunicorn
deploy ALL=(root) NOPASSWD: /usr/bin/systemctl reload nginx
deploy ALL=(root) NOPASSWD: /usr/sbin/nginx -t
deploy ALL=(root) NOPASSWD: /usr/sbin/nginx
deploy ALL=(root) NOPASSWD: /usr/bin/rm
deploy ALL=(root) NOPASSWD: /usr/bin/chown
deploy ALL=(root) NOPASSWD: /usr/bin/chmod
deploy ALL=(root) NOPASSWD: /usr/bin/journalctl
deploy ALL=(root) NOPASSWD: /usr/bin/tail
deploy ALL=(root) NOPASSWD: /usr/bin/bash /var/www/stayline/skyline_booking/scripts/install-nginx-stayline-vps.sh
SUDOERS_EOF
chmod 440 /etc/sudoers.d/deploy
visudo -c

echo "[5/5] Reload nginx"
/usr/sbin/nginx -t
systemctl reload nginx

echo "Done. Testing API..."
curl -sS -o /dev/null -w "API /api/health/ HTTP %{http_code}\n" https://staylinebooking.com/api/health/
curl -sS -o /dev/null -w "Homepage HTTP %{http_code}\n" https://staylinebooking.com/
ls -la /etc/nginx/sites-enabled/
