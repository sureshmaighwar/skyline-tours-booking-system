# Skyline Tours Room Booking - PostgreSQL 15
# Custom image for Docker Hub / init SQL on first boot.
# Example tags: YOUR_NAMESPACE/skyline-db:latest

FROM postgres:15-alpine

LABEL org.opencontainers.image.title="Skyline PostgreSQL" \
      org.opencontainers.image.description="PostgreSQL 15 for Stayline / Skyline booking"

# Defaults (override at runtime)
ENV POSTGRES_DB=skyline_booking \
    POSTGRES_USER=postgres \
    POSTGRES_PASSWORD=postgres

# Optional: run custom SQL on first start
COPY init.sql /docker-entrypoint-initdb.d/

HEALTHCHECK --interval=5s --timeout=5s --retries=5 \
  CMD pg_isready -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" || exit 1
