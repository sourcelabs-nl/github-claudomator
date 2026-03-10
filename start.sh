#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$SCRIPT_DIR/.dashboard.pid"
LOG_FILE="$SCRIPT_DIR/dashboard.log"

# Stop any existing instance first
"$SCRIPT_DIR/stop.sh"

echo "Starting automation dashboard..."
cd "$SCRIPT_DIR/dashboard"

# Use exec in subshell so the PID file tracks the actual next process
npx next dev 2>&1 | grep --line-buffered -v -E '^ *(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) /' >> "$LOG_FILE" &
echo $! > "$PID_FILE"
echo "Dashboard running at http://localhost:3000 (PID: $(cat "$PID_FILE"))"
echo "Logs: $LOG_FILE"
