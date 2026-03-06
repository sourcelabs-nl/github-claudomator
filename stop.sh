#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$SCRIPT_DIR/.dashboard.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID" 2>/dev/null
    # Also kill child processes (next dev)
    pkill -P "$PID" 2>/dev/null || true
    echo "Dashboard stopped (PID: $PID)"
  else
    echo "Dashboard was not running"
  fi
  rm -f "$PID_FILE"
else
  echo "No PID file found. Dashboard may not have been started with ./start.sh"
fi
