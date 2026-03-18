#!/usr/bin/env bash
# Runs claude -p with stream-json output, streams progress to stderr,
# and writes the final text result to stdout.
#
# Usage: ./claude-stream.sh "prompt text" [extra-args...]
set -euo pipefail

PROMPT="$1"
shift || true

# ============================================================
# SANDBOX CHECK — refuse to run without sandbox enabled
# ============================================================
SANDBOX_ENABLED=false

# Check all possible settings locations for sandbox config
for SETTINGS_FILE in \
  "$HOME/.claude/settings.json" \
  "$HOME/.claude/settings.local.json" \
  ".claude/settings.json" \
  ".claude/settings.local.json"; do
  if [ -f "$SETTINGS_FILE" ]; then
    SANDBOX_VAL=$(jq -r '.sandbox.enabled // empty' "$SETTINGS_FILE" 2>/dev/null) || true
    if [ "$SANDBOX_VAL" = "true" ]; then
      SANDBOX_ENABLED=true
      break
    fi
  fi
done

# Also check if sandbox was enabled via CLI (check claude config)
if [ "$SANDBOX_ENABLED" = false ]; then
  # Try to detect sandbox from claude's own config
  CLAUDE_CONFIG_DIR="$HOME/.claude"
  for f in "$CLAUDE_CONFIG_DIR"/settings*.json "$CLAUDE_CONFIG_DIR"/projects/*/settings*.json; do
    [ -f "$f" ] || continue
    SANDBOX_VAL=$(jq -r '.sandbox.enabled // empty' "$f" 2>/dev/null) || true
    if [ "$SANDBOX_VAL" = "true" ]; then
      SANDBOX_ENABLED=true
      break
    fi
  done
fi

if [ "$SANDBOX_ENABLED" = false ]; then
  echo "" >&2
  echo "================================================================" >&2
  echo "  WARNING: SANDBOX IS NOT ENABLED!" >&2
  echo "" >&2
  echo "  Running --dangerously-skip-permissions without sandbox" >&2
  echo "  gives Claude unrestricted access to your filesystem" >&2
  echo "  and network. This is unsafe!" >&2
  echo "" >&2
  echo "  To enable sandbox, run: /sandbox in Claude Code" >&2
  echo "  Or add to ~/.claude/settings.json:" >&2
  echo '    { "sandbox": { "enabled": true } }' >&2
  echo "" >&2
  echo "  Set SKIP_SANDBOX_CHECK=1 to bypass this warning." >&2
  echo "================================================================" >&2
  echo "" >&2

  if [ "${SKIP_SANDBOX_CHECK:-}" != "1" ]; then
    echo '{"status": "error", "error": "Sandbox is not enabled. Enable sandbox before running headless Claude commands. See dashboard logs for details."}'
    exit 1
  fi
fi

# Resolve tool paths so sandboxed Claude can find them
# (the sandbox shell may not source nvm/fnm, losing managed binaries)
ENV_HINT=""
TOOL_DIRS=""
for tool in node mvn java; do
  TOOL_PATH="$(which "$tool" 2>/dev/null)" || true
  if [ -n "$TOOL_PATH" ]; then
    TOOL_DIR="$(dirname "$TOOL_PATH")"
    case ":$TOOL_DIRS:" in
      *":$TOOL_DIR:"*) ;; # already added
      *) TOOL_DIRS="${TOOL_DIRS:+$TOOL_DIRS:}$TOOL_DIR" ;;
    esac
  fi
done
if [ -n "$TOOL_DIRS" ]; then
  ENV_HINT="IMPORTANT: Before running ANY Bash command that uses node, npm, npx, mvn, or java, you MUST first run: export PATH=\"$TOOL_DIRS:\$PATH\" — The sandbox does not have these tools on the default PATH. Run this export as a prefix to your commands or in a separate Bash call at the start.

"
fi

SANDBOX_HINT="IMPORTANT: You are running inside a sandbox. NEVER attempt to disable or bypass the sandbox. If a command fails due to sandbox restrictions, report the failure — do not work around it by disabling security measures.

"

PROMPT="${SANDBOX_HINT}${ENV_HINT}${PROMPT}"

echo "--- [$(date '+%Y-%m-%d %H:%M:%S')] Claude run started ---" >&2
if [ -n "${USER_INSTRUCTIONS:-}" ]; then
  echo "--- User instructions: ${USER_INSTRUCTIONS} ---" >&2
fi

FINAL_RESULT=""
STREAMED_TEXT=""
STREAMED=false

# Use a FIFO so we can track the claude PID and kill it on interrupt
FIFO=$(mktemp -u)
mkfifo "$FIFO"

claude -p "$PROMPT" --output-format stream-json --verbose --dangerously-skip-permissions "$@" 2>&2 > "$FIFO" &
CLAUDE_PID=$!

# Clean up claude process and FIFO on exit/signal
cleanup() {
  kill "$CLAUDE_PID" 2>/dev/null || true
  wait "$CLAUDE_PID" 2>/dev/null || true
  rm -f "$FIFO"
}
trap cleanup EXIT TERM INT

while IFS= read -r line; do
  TYPE=$(echo "$line" | jq -r '.type // empty' 2>/dev/null) || continue

  case "$TYPE" in
    assistant)
      # Assistant message with text content — stream it live to stderr
      TEXT=$(echo "$line" | jq -r '.message.content[]? | select(.type == "text") | .text // empty' 2>/dev/null) || true
      if [ -n "$TEXT" ]; then
        printf "%s\n" "$TEXT" >&2
        STREAMED_TEXT="${STREAMED_TEXT:+${STREAMED_TEXT}
}${TEXT}"
        STREAMED=true
      fi
      ;;
    result)
      # Final result — use for stdout only, don't echo to stderr (already streamed)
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
