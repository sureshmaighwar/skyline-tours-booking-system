"""
Stayline CardLock sync — Windows service or foreground loop.

**Foreground loop** (Task Scheduler friendly; no pywin32)::

    cd backend
    python scripts/door_lock_sync_service.py run-loop

**Windows service** (requires ``pip install pywin32``)::

    cd backend
    python scripts/door_lock_sync_service.py install
    python scripts/door_lock_sync_service.py start

Set ``CARDLOCK_DATABASE_PATH`` in ``.env`` (loaded via manage.py). Optionally set
``DJANGO_SETTINGS_MODULE=config.settings`` in the service environment.
"""
from __future__ import annotations

import logging
import os
import subprocess
import sys
import time
from pathlib import Path

LOG = logging.getLogger("door_lock_sync_service")

BACKEND_DIR = Path(__file__).resolve().parent.parent
MANAGE_PY = BACKEND_DIR / "manage.py"
SYNC_INTERVAL_SECONDS = 120


def _run_once() -> int:
    env = os.environ.copy()
    env.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    proc = subprocess.run(
        [sys.executable, str(MANAGE_PY), "sync_cardlock_mdb"],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        timeout=600,
    )
    if proc.stdout:
        LOG.info(proc.stdout.strip())
    if proc.stderr:
        LOG.warning(proc.stderr.strip())
    if proc.returncode != 0:
        LOG.error("sync_cardlock_mdb exited with %s", proc.returncode)
    return proc.returncode


def run_foreground_loop() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
    )
    LOG.info("Door lock sync loop started (interval=%ss)", SYNC_INTERVAL_SECONDS)
    while True:
        try:
            _run_once()
        except Exception:
            LOG.exception("sync pass failed")
        time.sleep(SYNC_INTERVAL_SECONDS)


def _run_service_loop(stop_event_handle) -> None:
    import win32event

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
    )
    LOG.info("Door lock sync Windows service running (interval=%ss)", SYNC_INTERVAL_SECONDS)
    while True:
        try:
            _run_once()
        except Exception:
            LOG.exception("sync pass failed")
        rc = win32event.WaitForSingleObject(stop_event_handle, SYNC_INTERVAL_SECONDS * 1000)
        if rc == win32event.WAIT_OBJECT_0:
            break
    LOG.info("Door lock sync service stopped")


def _service_main():
    try:
        import win32service
        import win32serviceutil
    except ImportError as exc:
        raise SystemExit(
            "pywin32 is required for Windows service mode. "
            "Use: python scripts/door_lock_sync_service.py run-loop"
        ) from exc

    class DoorLockSyncService(win32serviceutil.ServiceFramework):
        _svc_name_ = "StaylineDoorLockSync"
        _svc_display_name_ = "Stayline Door-Lock MDB Sync"
        _svc_description_ = "Runs manage.py sync_cardlock_mdb on an interval for CardLock RoomInfo."

        def __init__(self, args):
            win32serviceutil.ServiceFramework.__init__(self, args)
            import win32event

            self.stop_event = win32event.CreateEvent(None, 0, 0, None)

        def SvcStop(self):
            import win32event
            import win32service

            self.ReportServiceStatus(win32service.SERVICE_STOP_PENDING)
            win32event.SetEvent(self.stop_event)

        def SvcDoRun(self):
            _run_service_loop(self.stop_event)

    win32serviceutil.HandleCommandLine(DoorLockSyncService)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "run-loop":
        run_foreground_loop()
    else:
        _service_main()
