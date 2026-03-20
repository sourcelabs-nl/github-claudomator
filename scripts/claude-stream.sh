#!/usr/bin/env bash
# Runs claude -p with stream-json output, streams progress to stderr,
# and writes the final text result to stdout.
#
# Usage: ./claude-stream.sh "prompt text" [extra-args...]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROMPT="$1"
shift || true

# Isolation mode: sandbox, docker, or none
ISOLATION_MODE="${ISOLATION_MODE:-sandbox}"

if [ "$ISOLATION_MODE" = "sandbox" ]; then
  source "$SCRIPT_DIR/sandbox-hints.sh"
fi

echo "--- [$(date '+%Y-%m-%d %H:%M:%S')] Claude run started (isolation: ${ISOLATION_MODE}) ---" >&2
if [ -n "${USER_INSTRUCTIONS:-}" ]; then
  echo "--- User instructions: ${USER_INSTRUCTIONS} ---" >&2
fi

FINAL_RESULT=""
STREAMED_TEXT=""
STREAMED=false

# Use a FIFO so we can track the claude PID and kill it on interrupt
FIFO=$(mktemp -u)
mkfifo "$FIFO"

# Build the claude command
CLAUDE_CMD=(claude -p "$PROMPT" --output-format stream-json --verbose --dangerously-skip-permissions "$@")

# Launch claude — Docker wraps it, otherwise run directly
DOCKER_CREDS_FILE=""
if [ "$ISOLATION_MODE" = "docker" ]; then
  source "$SCRIPT_DIR/docker-exec.sh"
else
  "${CLAUDE_CMD[@]}" 2>&2 > "$FIFO" &
fi
CLAUDE_PID=$!

# Clean up claude process, FIFO, and temp credentials on exit/signal
cleanup() {
  kill "$CLAUDE_PID" 2>/dev/null || true
  wait "$CLAUDE_PID" 2>/dev/null || true
  rm -f "$FIFO"
  # Only clean up ephemeral files (not stable worktree-based ones)
  if [ -z "${DOCKER_CONTAINER_NAME:-}" ]; then
    rm -f "${DOCKER_CREDS_FILE:-}"
    rm -rf "${DOCKER_CLAUDE_DIR:-}"
  fi
  rm -f "${DOCKER_SETTINGS_FILE:-}" "${DOCKER_HOOK_SCRIPT:-}"
}
trap cleanup EXIT TERM INT

while IFS= read -r line; do
  TYPE=$(echo "$line" | jq -r '.type // empty' 2>/dev/null) || continue

  case "$TYPE" in
    assistant)
      TEXT=$(echo "$line" | jq -r '.message.content[]? | select(.type == "text") | .text // empty' 2>/dev/null) || true
      if [ -n "$TEXT" ]; then
        printf "%s\n" "$TEXT" >&2
        STREAMED_TEXT="${STREAMED_TEXT:+${STREAMED_TEXT}
}${TEXT}"
        STREAMED=true
      fi
      ;;
    result)
      FINAL_RESULT=$(echo "$line" | jq -r '.result // empty' 2>/dev/null) || true
      COST=$(echo "$line" | jq -r '.cost_usd // empty' 2>/dev/null) || true
      DURATION=$(echo "$line" | jq -r '.duration_ms // empty' 2>/dev/null) || true
      if [ -n "$COST" ]; then
        echo "" >&2
        echo "[Cost: \$${COST}, Duration: ${DURATION}ms]" >&2
      fi
      ;;
  esac
done < "$FIFO"

wait "$CLAUDE_PID" 2>/dev/null || true

if [ "$STREAMED" = true ]; then
  echo "" >&2
fi

echo "--- [$(date '+%Y-%m-%d %H:%M:%S')] Claude run finished ---" >&2

# Output the final result to stdout — fall back to streamed assistant text
# when the result field is empty (e.g. when Claude ends on a tool call)
if [ -n "$FINAL_RESULT" ]; then
  echo "$FINAL_RESULT"
else
  echo "$STREAMED_TEXT"
fi
