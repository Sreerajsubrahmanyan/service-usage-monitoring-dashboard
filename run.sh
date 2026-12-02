#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

if [[ ! -x "$BACKEND/venv/bin/python" ]]; then
  python3 -m venv "$BACKEND/venv"
fi
"$BACKEND/venv/bin/python" -m pip install -r "$BACKEND/requirements.txt"
if [[ ! -d "$FRONTEND/node_modules" ]]; then
  (cd "$FRONTEND" && npm install)
fi

cd "$BACKEND"
"$BACKEND/venv/bin/python" manage.py runserver 127.0.0.1:8000 &
backend_pid=$!
(cd "$FRONTEND" && npm run dev -- --host 127.0.0.1) &
frontend_pid=$!
cleanup() {
  kill "$backend_pid" "$frontend_pid" 2>/dev/null || true
  wait "$backend_pid" "$frontend_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
wait -n "$backend_pid" "$frontend_pid"
