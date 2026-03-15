#!/usr/bin/env bash
# Entrypoint: wait for PostgreSQL, then run the main command.
set -e
export POSTGRES_HOST="${POSTGRES_HOST:-db}"
export POSTGRES_PORT="${POSTGRES_PORT:-5432}"
./wait-for-it.sh "$POSTGRES_HOST:$POSTGRES_PORT" -t 60 -- "$@"
