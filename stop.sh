#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$SCRIPT_DIR/.dashboard.pid"
PORT=$(grep '^\s*port:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"')
PORT="${PORT:-3000}"
DATA_DIR=$(grep '^\s*data_dir:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"') || true
DATA_DIR="${DATA_DIR:-.}"
if [[ "$DATA_DIR" != /* ]]; then
  DATA_DIR="$SCRIPT_DIR/$DATA_DIR"
fi
LOCK_FILE="$DATA_DIR/.dashboard.lock"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    # Kill the process group to catch all children
    kill -- -"$PID" 2>/dev/null || kill "$PID" 2>/dev/null || true
    pkill -P "$PID" 2>/dev/null || true
    echo "Dashboard stopped (PID: $PID)"
  else
    echo "Dashboard was not running (stale PID file)"
  fi
  rm -f "$PID_FILE"
fi

# Fallback: kill any process still on the dashboard port
PORT_PIDS=$(lsof -ti :"$PORT" 2>/dev/null || true)
if [ -n "$PORT_PIDS" ]; then
  echo "$PORT_PIDS" | xargs kill 2>/dev/null || true
  echo "Killed remaining process(es) on port $PORT"
fi

# Remove lock file
rm -f "$LOCK_FILE"

# Stop socket proxy if it's running
if docker inspect socket-proxy &>/dev/null; then
  "$SCRIPT_DIR/scripts/socket-proxy-stop.sh"
fi
