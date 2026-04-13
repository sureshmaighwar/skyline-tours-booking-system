"""
Celery app for Skyline Tours - load Django settings and discover tasks.

On Windows, prefork/billiard multiprocessing is unreliable (PermissionError, invalid handles).
The worker pool defaults to **solo** on win32 so `celery -A config worker` works without
always passing `--pool=solo`. Linux/macOS keep the default (prefork).
"""
import os
import sys

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("config")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

if sys.platform == "win32":
    app.conf.update(
        worker_pool="solo",
        worker_prefetch_multiplier=1,
    )


@app.task(bind=True)
def debug_task(self):
    print(f"Request: {self.request!r}")
