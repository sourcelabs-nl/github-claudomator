#!/usr/bin/env bash
set -euo pipefail

# Extracts credentials from the host and writes .env.docker for docker compose.
# Fails fast with clear error messages when prerequisites are missing.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$SCRIPT_DIR/.env.docker"
ERRORS=0

echo "Setting up Claudomator Docker environment..."
echo ""

# --- GitHub token ---
GH_TOKEN=$(gh auth token 2>/dev/null) || true
if [ -z "$GH_TOKEN" ]; then
  echo "ERROR: GitHub CLI not authenticated."
  echo "  Fix: run 'gh auth login' and ensure you have repo + project scopes."
  ERRORS=$((ERRORS + 1))
else
  echo "OK  GitHub token extracted"
fi

# --- Claude credentials ---
CLAUDE_AUTH_LINE=""
if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  CLAUDE_AUTH_LINE="ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}"
  echo "OK  Claude API key found (ANTHROPIC_API_KEY)"
else
  # macOS: extract OAuth token from Keychain
  CREDS=$(security find-generic-password -s "Claude Code-credentials" -w 2>/dev/null) || true
  # Linux: read from credentials file
  if [ -z "$CREDS" ] && [ -f "$HOME/.claude/.credentials.json" ]; then
    CREDS=$(cat "$HOME/.claude/.credentials.json" 2>/dev/null) || true
  fi
  if [ -n "$CREDS" ]; then
    CLAUDE_AUTH_LINE="CLAUDE_CREDENTIALS=${CREDS}"
    echo "OK  Claude OAuth credentials extracted"
  else
    echo "ERROR: No Claude credentials found."
    echo "  Fix: set ANTHROPIC_API_KEY or authenticate with 'claude' CLI (OAuth)."
    ERRORS=$((ERRORS + 1))
  fi
fi

# --- Git identity ---
GIT_USER_NAME=$(git config user.name 2>/dev/null) || true
GIT_USER_EMAIL=$(git config user.email 2>/dev/null) || true
if [ -z "$GIT_USER_NAME" ] || [ -z "$GIT_USER_EMAIL" ]; then
  echo "WARN Git identity not fully configured (git config user.name / user.email)."
  echo "     Commits will use defaults. You can override in config.yaml under 'git:'."
else
  echo "OK  Git identity: $GIT_USER_NAME <$GIT_USER_EMAIL>"
fi

# --- Fail fast ---
if [ "$ERRORS" -gt 0 ]; then
  echo ""
  echo "Setup failed — fix the errors above and re-run."
  exit 1
fi

# --- Write .env.docker ---
cat > "$ENV_FILE" <<EOF
GH_TOKEN=${GH_TOKEN}
${CLAUDE_AUTH_LINE}
GIT_USER_NAME=${GIT_USER_NAME}
GIT_USER_EMAIL=${GIT_USER_EMAIL}
EOF

chmod 600 "$ENV_FILE"

echo ""
echo "Credentials written to docker/.env.docker"
echo ""
echo "Next steps:"
echo "  1. Copy and edit config.yaml:  cp config.yaml.template config.yaml"
echo "  2. Start Claudomator:          docker compose up -d"
echo "  3. Open dashboard:             http://localhost:3000"
