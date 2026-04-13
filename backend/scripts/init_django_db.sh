#!/usr/bin/env bash
# Stayline — migrate + seed_data (Django / FinalDB schema).
# Do not use on a database that only has database/new_schema.sql applied.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${BACKEND_ROOT}"
if [[ -x "${BACKEND_ROOT}/.venv/bin/python" ]]; then
  PY="${BACKEND_ROOT}/.venv/bin/python"
else
  PY="python3"
fi
"${PY}" manage.py migrate
"${PY}" manage.py seed_data
echo "Done. See docs/LOGIN_CREDENTIALS_AND_FLOW.txt"
