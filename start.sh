#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$SCRIPT_DIR/.dashboard.pid"
PORT=$(grep '^\s*port:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"')
PORT="${PORT:-3000}"

# Resolve data directory from config (default: project root)
DATA_DIR=$(grep '^\s*data_dir:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"') || true
DATA_DIR="${DATA_DIR:-.}"
if [[ "$DATA_DIR" != /* ]]; then
  DATA_DIR="$SCRIPT_DIR/$DATA_DIR"
fi
mkdir -p "$DATA_DIR"
LOG_FILE="$DATA_DIR/dashboard.log"
LOCK_FILE="$DATA_DIR/.dashboard.lock"

# Prevent running alongside Docker
if [ -f "$LOCK_FILE" ]; then
  LOCK_RUNNER=$(cat "$LOCK_FILE")
  echo "ERROR: Dashboard is already running via $LOCK_RUNNER (lock: $LOCK_FILE)" >&2
  echo "Stop it first before starting locally." >&2
  exit 1
fi

# Stop any existing instance first
"$SCRIPT_DIR/stop.sh"

echo "Starting automation dashboard..."
cd "$SCRIPT_DIR/dashboard"

# Install dependencies if node_modules is missing or package.json has changed
if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules/.package-lock.json" ]; then
  echo "Installing npm dependencies..."
  npm install --no-audit --no-fund
fi

# Redirect output directly so $! captures the Next.js process PID
npx next dev --port "$PORT" >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"
echo "local" > "$LOCK_FILE"
echo "Dashboard running at http://localhost:$PORT (PID: $(cat "$PID_FILE"))"
echo "Logs: $LOG_FILE"
