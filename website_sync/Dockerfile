# CardLock.mdb → HTTP API agent. Mount CardLock.mdb read-only and a writable config/state dir.
FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    unixodbc \
    odbc-mdbtools \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && odbcinst -q -d

WORKDIR /app
COPY requirements.txt /app/requirements.txt
RUN pip install -r /app/requirements.txt
COPY agent.py /app/agent.py

# Default config path; override with docker compose command args.
CMD ["python", "/app/agent.py", "--config", "/config/config.json", "--verbose"]
