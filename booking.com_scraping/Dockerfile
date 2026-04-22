# Booking extranet + Gmail watcher (see README.md). API push: API_ENDPOINT_URL + API_BEARER_TOKEN.
FROM python:3.12-bookworm

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements-docker.txt /app/requirements-docker.txt
RUN pip install -r /app/requirements-docker.txt \
    && playwright install --with-deps chromium

# main.py defaults BOOKING_BROWSER_CHANNEL=chrome (host Google Chrome). This image only has Playwright Chromium.
ENV BOOKING_BROWSER_CHANNEL=chromium

COPY main.py generate_refresh_token.py /app/

RUN mkdir -p /app/output

# RUN_FOREVER=1 for daemon-style loop (see main.py). Mount /app/output for JSON state.
CMD ["python", "/app/main.py"]
