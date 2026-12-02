#!/usr/bin/env bash
# Starts HiveOut for local development.
#
#   ./dev.sh          the API (port 8000) and the website (port 3000) together; Ctrl+C stops both
#   ./dev.sh api      only the API
#   ./dev.sh web      only the website
#
# Uses the Node in .tools/ if it is there (otherwise the Node on your PATH) and the Python in backend/venv.
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
WHAT="${1:-all}"
case "$WHAT" in all|api|web) ;; *) echo "Usage: ./dev.sh [api|web]"; exit 1 ;; esac

[ -x "$ROOT/.tools/node/bin/node" ] && export PATH="$ROOT/.tools/node/bin:$PATH"

if [ "$WHAT" != "web" ] && [ ! -x "$ROOT/backend/venv/bin/uvicorn" ]; then
  echo "The API's Python environment is missing. Set it up once with:"
  echo "  cd backend && python3.12 -m venv venv && ./venv/bin/pip install -r requirements-dev.txt"
  echo "(use a Python from uv, Homebrew or python.org, not the macOS built-in one)"
  exit 1
fi
if [ "$WHAT" != "api" ]; then
  command -v npm >/dev/null 2>&1 || { echo "Node is missing: put it in .tools/node or install it so that 'npm' works."; exit 1; }
  [ -d "$ROOT/frontend/node_modules" ] || (cd "$ROOT/frontend" && npm install) || exit 1
fi

free_port() { pids=$(lsof -ti tcp:"$1" 2>/dev/null); [ -n "$pids" ] && kill $pids 2>/dev/null; return 0; }
PIDS=""
cleanup() { echo; echo "Stopping..."; [ -n "$PIDS" ] && kill $PIDS 2>/dev/null; wait 2>/dev/null; exit 0; }
trap cleanup INT TERM

if [ "$WHAT" != "web" ]; then
  free_port 8000
  (cd "$ROOT/backend" && exec ./venv/bin/uvicorn app.main:app --reload --port 8000) &
  PIDS="$PIDS $!"
fi
if [ "$WHAT" != "api" ]; then
  free_port 3000
  (cd "$ROOT/frontend" && exec npm run dev) &
  PIDS="$PIDS $!"
fi
sleep 1

echo
[ "$WHAT" != "api" ] && echo "  Website  http://localhost:3000"
[ "$WHAT" != "web" ] && echo "  API      http://localhost:8000   (docs: /docs)"
[ "$WHAT" != "api" ] && echo "  Admin    http://localhost:3000/admin/login"
echo
wait
