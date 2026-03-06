#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$SCRIPT_DIR/.dashboard.pid"
LOG_FILE="$SCRIPT_DIR/dashboard.log"

# Check if already running
if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "Dashboard is already running (PID: $(cat "$PID_FILE"))"
  exit 0
fi

echo "Starting automation dashboard..."
cd "$SCRIPT_DIR/dashboard"

npm run dev >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"
echo "Dashboard running at http://localhost:3000 (PID: $(cat "$PID_FILE"))"
echo "Logs: $LOG_FILE"
