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

# Auto-build Docker isolation image if needed
ISOLATION_MODE=$(grep '^\s*mode:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"')
if [ "${ISOLATION_MODE:-}" = "docker" ]; then
  DOCKER_IMAGE=$(grep '^\s*image:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | head -1 | awk '{print $2}' | tr -d '"') || true
  DOCKER_IMAGE="${DOCKER_IMAGE:-automation-claude:latest}"
  if ! docker image inspect "$DOCKER_IMAGE" >/dev/null 2>&1; then
    echo "Isolation mode is 'docker' but image '$DOCKER_IMAGE' not found — building it..."
    docker build -f "$SCRIPT_DIR/docker/Dockerfile.claude" -t "$DOCKER_IMAGE" "$SCRIPT_DIR"
    echo "Docker isolation image built successfully."
  fi

fi

# Stop any existing instance first
"$SCRIPT_DIR/stop.sh"

# Auto-start socket proxy if enabled (after stop.sh, which tears it down)
if [ "${ISOLATION_MODE:-}" = "docker" ]; then
  SOCKET_PROXY_ENABLED=$(grep -A2 'socket_proxy:' "$SCRIPT_DIR/config.yaml" 2>/dev/null | grep 'enabled:' | head -1 | awk '{print $2}' | tr -d '"') || true
  if [ "${SOCKET_PROXY_ENABLED:-}" = "true" ]; then
    "$SCRIPT_DIR/scripts/socket-proxy-start.sh"
  fi
fi

echo "Starting automation dashboard..."
cd "$SCRIPT_DIR/dashboard"

# Install dependencies if node_modules is missing or package.json has changed
if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules/.package-lock.json" ]; then
  echo "Installing npm dependencies..."
  npm install --no-audit --no-fund
fi

# Build if .next is missing, is a stale dev build, or source files have changed
if [ ! -f ".next/BUILD_ID" ] || [ ! -f ".next/prerender-manifest.json" ] || [ -n "$(find src -newer .next/BUILD_ID -print -quit 2>/dev/null)" ]; then
  echo "Building dashboard..."
  rm -rf .next
  npx next build
fi

# Redirect output directly so $! captures the Next.js process PID
npx next start --port "$PORT" >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"
echo "local" > "$LOCK_FILE"
echo "Dashboard running at http://localhost:$PORT (PID: $(cat "$PID_FILE"))"
echo "Logs: $LOG_FILE"
