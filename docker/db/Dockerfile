# Skyline Tours Room Booking - PostgreSQL 15
# Docker Hub: sainsuresh/skyline-db
# Pre-configured database and user via env or init script

FROM postgres:15-alpine

# Defaults (override at runtime)
ENV POSTGRES_DB=skyline_booking \
    POSTGRES_USER=postgres \
    POSTGRES_PASSWORD=postgres

# Optional: run custom SQL on first start
COPY init.sql /docker-entrypoint-initdb.d/

HEALTHCHECK --interval=5s --timeout=5s --retries=5 \
  CMD pg_isready -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" || exit 1
