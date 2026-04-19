# Skyline Tours Room Booking - Backend (Stayline API)
# Multi-stage image for Docker Hub / self-hosted registries.
# Example tags: YOUR_NAMESPACE/skyline-backend:latest

# ---- Builder ----
FROM python:3.11-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip && pip install --no-cache-dir -r requirements.txt gunicorn

# ---- Runtime ----
FROM python:3.11-slim AS runtime

LABEL org.opencontainers.image.title="Skyline Backend" \
      org.opencontainers.image.description="Django REST API for Stayline room booking" \
      org.opencontainers.image.source="https://github.com/your-org/skyline_booking"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=config.settings

# System deps: libpq, curl (health check), netcat-openbsd (wait-for-it)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    netcat-openbsd \
    && rm -rf /var/lib/apt/lists/*

# Non-root user (appuser)
RUN groupadd --gid 1000 appuser \
    && useradd --uid 1000 --gid appuser --shell /bin/bash --create-home appuser

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Application code and scripts
COPY --chown=appuser:appuser . .
COPY --chown=appuser:appuser wait-for-it.sh entrypoint.sh ./
RUN chmod +x wait-for-it.sh entrypoint.sh

# Writable dirs
RUN mkdir -p staticfiles media && chown -R appuser:appuser staticfiles media

USER appuser

EXPOSE 8000

# Health check: /api/health/
HEALTHCHECK --interval=30s --timeout=10s --retries=3 --start-period=40s \
  CMD curl -f http://localhost:8000/api/health/ || exit 1

ENTRYPOINT ["./entrypoint.sh"]
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "4", "--threads", "2", "--timeout", "120", "--access-logfile", "-", "--error-logfile", "-"]
