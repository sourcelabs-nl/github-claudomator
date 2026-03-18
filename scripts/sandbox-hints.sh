#!/usr/bin/env bash
# Prepare sandbox-specific prompt hints for Claude Code.
# Checks if sandbox is enabled, resolves tool paths, and prepends hints to PROMPT.
#
# Modifies: PROMPT (prepends sandbox prohibition + PATH export hints)
#
# Must be sourced, not executed: source sandbox-hints.sh

SANDBOX_ENABLED=false
for SETTINGS_FILE in \
  "$HOME/.claude/settings.json" \
  "$HOME/.claude/settings.local.json"; do
  if [ -f "$SETTINGS_FILE" ]; then
    SANDBOX_VAL=$(jq -r '.sandbox.enabled // empty' "$SETTINGS_FILE" 2>/dev/null) || true
    if [ "$SANDBOX_VAL" = "true" ]; then
      SANDBOX_ENABLED=true
      break
    fi
  fi
done

if [ "$SANDBOX_ENABLED" = false ]; then
  echo "WARNING: isolation.mode is 'sandbox' but sandbox is not enabled in ~/.claude/settings.json" >&2
fi

# Resolve tool paths (sandbox shell doesn't source nvm/fnm)
ENV_HINT=""
TOOL_DIRS=""
for tool in node mvn java; do
  TOOL_PATH="$(which "$tool" 2>/dev/null)" || true
  if [ -n "$TOOL_PATH" ]; then
    TOOL_DIR="$(dirname "$TOOL_PATH")"
    case ":$TOOL_DIRS:" in
      *":$TOOL_DIR:"*) ;;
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
