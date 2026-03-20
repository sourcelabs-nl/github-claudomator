#!/usr/bin/env bash
set -euo pipefail

echo "Configuring Claudomator container..."

# --- Git identity ---
# Priority: config.yaml git section > env vars
GIT_NAME=""
GIT_EMAIL=""

# Check config.yaml for git overrides
if [ -f config.yaml ]; then
  CONFIG_GIT_NAME=$(grep '^\s*user_name:' config.yaml 2>/dev/null | head -1 | sed 's/.*user_name:\s*//' | tr -d '"' | tr -d "'") || true
  CONFIG_GIT_EMAIL=$(grep '^\s*user_email:' config.yaml 2>/dev/null | head -1 | sed 's/.*user_email:\s*//' | tr -d '"' | tr -d "'") || true
  [ -n "$CONFIG_GIT_NAME" ] && GIT_NAME="$CONFIG_GIT_NAME"
  [ -n "$CONFIG_GIT_EMAIL" ] && GIT_EMAIL="$CONFIG_GIT_EMAIL"
fi

# Fall back to env vars
[ -z "$GIT_NAME" ] && GIT_NAME="${GIT_USER_NAME:-}"
[ -z "$GIT_EMAIL" ] && GIT_EMAIL="${GIT_USER_EMAIL:-}"

if [ -n "$GIT_NAME" ]; then
  git config --global user.name "$GIT_NAME"
  echo "Git user.name: $GIT_NAME"
fi
if [ -n "$GIT_EMAIL" ]; then
  git config --global user.email "$GIT_EMAIL"
  echo "Git user.email: $GIT_EMAIL"
fi

# --- GitHub auth ---
if [ -n "${GH_TOKEN:-}" ]; then
  gh auth setup-git
  echo "GitHub CLI authenticated"
else
  echo "WARNING: GH_TOKEN not set — gh CLI will not be authenticated"
fi

# --- Claude credentials ---
if [ -n "${CLAUDE_CREDENTIALS:-}" ]; then
  mkdir -p /root/.claude
  echo "$CLAUDE_CREDENTIALS" > /root/.claude/.credentials.json
  chmod 600 /root/.claude/.credentials.json
  echo "Claude OAuth credentials configured"
elif [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  echo "Claude API key configured"
else
  echo "WARNING: No Claude credentials found"
fi

# --- Isolation mode ---
export ISOLATION_MODE=none
export RUNNING_IN_DOCKER=true

# --- Proxy for Claude containers ---
# When running in Docker Compose with squid sidecar, HTTP_PROXY is set on this container.
# Export DOCKER_PROXY_URL so pipeline scripts pass it to Claude containers.
if [ -n "${HTTP_PROXY:-}" ]; then
  export DOCKER_PROXY_URL="$HTTP_PROXY"
  echo "Proxy configured for Claude containers: $DOCKER_PROXY_URL"
fi

# --- Check for conflicting local dashboard ---
LOCK_FILE="/app/data/.dashboard.lock"
if [ -f "$LOCK_FILE" ]; then
  LOCK_RUNNER=$(cat "$LOCK_FILE")
  echo "ERROR: Dashboard is already running via $LOCK_RUNNER (lock: $LOCK_FILE)" >&2
  echo "Stop it first before starting in Docker." >&2
  exit 1
fi

# Write lock and remove on exit
echo "docker" > "$LOCK_FILE"
trap 'rm -f "$LOCK_FILE"' EXIT TERM INT

# --- Start dashboard ---
echo "Starting dashboard..."
cd /app/dashboard

# Run Next.js in production mode (built at image build time)
exec npx next start --hostname 0.0.0.0 --port "${PORT:-3000}"
