# Backend testing

## Setup

```bash
cd skyline_booking/backend
pip install -r requirements.txt
```

Optional: use in-memory SQLite for tests (set before running pytest):

```bash
set RUNNING_TESTS=1   # Windows
export RUNNING_TESTS=1  # Linux/macOS
```

If not set, Django/pytest-django will use the configured database (e.g. `test_skyline_booking` for PostgreSQL).

## Commands

- **Run all tests**
  ```bash
  pytest
  ```

- **Run with coverage**
  ```bash
  pytest --cov=apps --cov-report=term-missing
  ```

- **HTML coverage report**
  ```bash
  pytest --cov=apps --cov-report=html
  ```
  Open `htmlcov/index.html`.

- **XML coverage (for CI)**
  ```bash
  pytest --cov=apps --cov-report=xml
  ```
  Produces `coverage.xml`. Fail if coverage &lt; 80%:
  ```bash
  pytest --cov=apps --cov-fail-under=80 --cov-report=xml --cov-report=term
  ```

- **Run a specific app**
  ```bash
  pytest apps/accounts/tests/
  pytest apps/rooms/tests/
  pytest apps/bookings/tests/
  pytest apps/door_locks/tests/
  pytest apps/payments/tests/
  pytest apps/admin/tests/
  ```

- **Run a specific test**
  ```bash
  pytest -k test_login
  pytest apps/accounts/tests/test_views.py::TestLogin::test_login_success
  ```

- **Exclude slow/integration**
  ```bash
  pytest -m "not slow and not integration"
  ```

## Structure

- `pytest.ini` – pytest and Django settings module
- `conftest.py` – shared fixtures: `api_client`, `authenticated_client`, `admin_client`, `user_factory`
- `.coveragerc` – coverage config, fail under 80%, omit migrations/tests
- `apps/*/factories.py` – Factory Boy: `UserFactory`, `RoomFactory`, `BookingFactory`, `PaymentFactory`, `DoorLockFactory`
- `apps/*/fixtures/` – optional JSON fixtures: `test_users.json`, `test_rooms.json`, `test_bookings.json`
- `apps/*/tests/test_models.py` – unit tests for models
- `apps/*/tests/test_views.py` – API tests
- `tests/integration/` – booking flow, payment webhook, email (mocked)
- `tests/security/` – auth bypass, SQL injection, permissions
- `tests/performance/` – query count checks

## Load fixtures

```bash
python manage.py loaddata apps/accounts/fixtures/test_users.json
python manage.py loaddata apps/rooms/fixtures/test_rooms.json
python manage.py loaddata apps/bookings/fixtures/test_bookings.json
```

Note: User fixtures use hashed passwords; for API login in tests use Factory Boy or create users in the test.

## CI

Example (fail if coverage &lt; 80%):

```bash
pytest --cov=apps --cov-fail-under=80 --cov-report=xml --cov-report=html -v
```
