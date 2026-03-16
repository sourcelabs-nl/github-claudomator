#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$SCRIPT_DIR/.dashboard.pid"
LOG_FILE="$SCRIPT_DIR/dashboard.log"
PORT=$(grep '^\s*port:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"')
PORT="${PORT:-3000}"

# Stop any existing instance first
"$SCRIPT_DIR/stop.sh"

echo "Starting automation dashboard..."
cd "$SCRIPT_DIR/dashboard"

# Install dependencies if node_modules is missing or package.json has changed
if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules/.package-lock.json" ]; then
  echo "Installing npm dependencies..."
  npm install --no-audit --no-fund
fi

# Use exec in subshell so the PID file tracks the actual next process
npx next dev --port "$PORT" 2>&1 | grep --line-buffered -v -E '^ *(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) /' >> "$LOG_FILE" &
echo $! > "$PID_FILE"
echo "Dashboard running at http://localhost:$PORT (PID: $(cat "$PID_FILE"))"
echo "Logs: $LOG_FILE"
