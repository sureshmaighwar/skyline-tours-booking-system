#!/usr/bin/env bash
# Wait for a host:port to be reachable, then run command.
# Usage: wait-for-it.sh <host>:<port> [-t timeout] [-- command args]
# Example: wait-for-it.sh db:5432 -t 60 -- python manage.py migrate

set -e
hostport="$1"
shift || true
timeout=60
cmd=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    -t) timeout="$2"; shift 2 ;;
    --) shift; cmd=("$@"); break ;;
    *) shift ;;
  esac
done

if [[ -z "$hostport" ]]; then
  echo "Usage: wait-for-it.sh <host>:<port> [-t timeout] [-- command]"
  exit 1
fi

host="${hostport%%:*}"
port="${hostport##*:}"
echo "Waiting for $host:$port (timeout ${timeout}s)..."
for i in $(seq 1 "$timeout"); do
  if nc -z "$host" "$port" 2>/dev/null; then
    echo "$host:$port is available."
    if [[ ${#cmd[@]} -gt 0 ]]; then
      exec "${cmd[@]}"
    fi
    exit 0
  fi
  sleep 1
done
echo "Timeout waiting for $host:$port"
exit 1
