#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$ROOT_DIR/.pids"

stop_service() {
  local name="$1"
  local pid_file="$PID_DIR/$name.pid"

  if [ ! -f "$pid_file" ]; then
    echo "$name is not running (no PID file)."
    return 0
  fi

  local pid
  pid="$(cat "$pid_file")"

  if [ -z "$pid" ] || ! kill -0 "$pid" 2>/dev/null; then
    echo "$name process is not active; cleaning up PID file."
    rm -f "$pid_file"
    return 0
  fi

  echo "Stopping $name (PID $pid) and its child processes..."

  # Terminate direct children first, then the parent process
  if command -v pkill >/dev/null 2>&1; then
    pkill -TERM -P "$pid" 2>/dev/null || true
  fi
  kill -TERM "$pid" 2>/dev/null || true

  local waited=0
  while kill -0 "$pid" 2>/dev/null && [ "$waited" -lt 10 ]; do
    sleep 1
    waited=$((waited + 1))
  done

  if kill -0 "$pid" 2>/dev/null; then
    if command -v pkill >/dev/null 2>&1; then
      pkill -KILL -P "$pid" 2>/dev/null || true
    fi
    kill -KILL "$pid" 2>/dev/null || true
  fi

  rm -f "$pid_file"
  echo "$name stopped."
}

stop_service "frontend"
stop_service "backend"

if [ -d "$PID_DIR" ] && [ -z "$(ls -A "$PID_DIR")" ]; then
  rmdir "$PID_DIR"
fi
