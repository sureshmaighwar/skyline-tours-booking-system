"""Lightweight concurrent API smoke (not a full Locust replacement)."""
from concurrent.futures import ThreadPoolExecutor, as_completed

import pytest
from rest_framework.test import APIClient

from apps.rooms.factories import RoomFactory


# TransactionTestCase: threaded APIClient connections must see DB state without
# pytest-django's default per-test atomic block (SQLite lock / visibility).
@pytest.mark.django_db(transaction=True)
@pytest.mark.slow
@pytest.mark.performance
def test_concurrent_room_list_reads():
    """Many parallel readers against room list (stress-ish, in-process)."""
    RoomFactory.create_batch(5)

    def one_request(_):
        c = APIClient()
        return c.get("/api/rooms/").status_code

    with ThreadPoolExecutor(max_workers=20) as ex:
        futures = [ex.submit(one_request, i) for i in range(40)]
        codes = [f.result() for f in as_completed(futures)]

    assert all(c == 200 for c in codes)
