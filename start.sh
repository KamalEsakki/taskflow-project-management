#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$ROOT_DIR/.pids"
LOG_DIR="$ROOT_DIR/logs"

mkdir -p "$PID_DIR" "$LOG_DIR"

# Basic configuration checks
if ! command -v python3 >/dev/null 2>&1 && ! command -v python >/dev/null 2>&1; then
  echo "Error: Python 3 is required but not installed."
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Error: Node.js and npm are required but not installed."
  exit 1
fi

if [ ! -f "$ROOT_DIR/backend/.env" ] && [ ! -f "$ROOT_DIR/.env" ]; then
  echo "Warning: No .env file found. Copying .env.example to backend/.env..."
  cp "$ROOT_DIR/backend/.env.example" "$ROOT_DIR/backend/.env"
fi

if [ ! -f "$ROOT_DIR/frontend/.env.local" ] && [ -f "$ROOT_DIR/frontend/.env.example" ]; then
  cp "$ROOT_DIR/frontend/.env.example" "$ROOT_DIR/frontend/.env.local"
fi

PYTHON_BIN="python3"
if ! command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi

if [ -x "$ROOT_DIR/backend/.venv/bin/python" ]; then
  VENV_PYTHON="$ROOT_DIR/backend/.venv/bin/python"
elif [ -x "$ROOT_DIR/backend/.venv/Scripts/python.exe" ]; then
  VENV_PYTHON="$ROOT_DIR/backend/.venv/Scripts/python.exe"
else
  echo "Creating Python virtual environment and installing backend dependencies..."
  "$PYTHON_BIN" -m venv "$ROOT_DIR/backend/.venv"
  if [ -x "$ROOT_DIR/backend/.venv/bin/python" ]; then
    VENV_PYTHON="$ROOT_DIR/backend/.venv/bin/python"
  else
    VENV_PYTHON="$ROOT_DIR/backend/.venv/Scripts/python.exe"
  fi
  "$VENV_PYTHON" -m pip install -r "$ROOT_DIR/backend/requirements.txt"
fi

if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "Installing frontend dependencies..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

# Prevent duplicate starts
for svc in backend frontend; do
  if [ -f "$PID_DIR/$svc.pid" ]; then
    existing_pid="$(cat "$PID_DIR/$svc.pid")"
    if kill -0 "$existing_pid" 2>/dev/null; then
      echo "$svc is already running (PID $existing_pid). Run ./stop.sh first."
      exit 1
    fi
    rm -f "$PID_DIR/$svc.pid"
  fi
done

echo "Starting FastAPI backend on http://localhost:8000 ..."
(
  cd "$ROOT_DIR/backend"
  exec "$VENV_PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port 8000
) >"$LOG_DIR/backend.log" 2>&1 &
BACKEND_PID=$!
echo "$BACKEND_PID" >"$PID_DIR/backend.pid"

echo "Starting Next.js frontend on http://localhost:3000 ..."
(
  cd "$ROOT_DIR/frontend"
  if [ -d "$ROOT_DIR/frontend/.next" ]; then
    exec npm run start
  else
    exec npm run dev
  fi
) >"$LOG_DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo "$FRONTEND_PID" >"$PID_DIR/frontend.pid"

sleep 2
if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
  echo "Backend failed to start. Check logs/backend.log"
  exit 1
fi

if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
  echo "Frontend failed to start. Check logs/frontend.log"
  exit 1
fi

echo "Services started successfully:"
echo "  Frontend: http://localhost:3000"
echo "  Backend:  http://localhost:8000"
echo "  API Docs: http://localhost:8000/docs"
echo "Run ./stop.sh to stop both services."
