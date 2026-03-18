#!/usr/bin/env bash
# Resolve Claude Code credentials for Docker containers.
# Extracts OAuth tokens from macOS Keychain or Linux credentials file.
#
# Sets: DOCKER_CREDS_FILE (path to temp file, empty if using API key or not found)
# Appends to: DOCKER_ARGS array
#
# Must be sourced, not executed: source resolve-credentials.sh

DOCKER_CREDS_FILE=""

if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  DOCKER_ARGS+=(-e ANTHROPIC_API_KEY)
else
  # macOS: extract OAuth token from Keychain
  CREDS=$(security find-generic-password -s "Claude Code-credentials" -w 2>/dev/null) || true
  # Linux: read from credentials file
  if [ -z "$CREDS" ] && [ -f "$HOME/.claude/.credentials.json" ]; then
    CREDS=$(cat "$HOME/.claude/.credentials.json" 2>/dev/null) || true
  fi
  if [ -n "$CREDS" ]; then
    DOCKER_CREDS_FILE=$(mktemp)
    echo "$CREDS" > "$DOCKER_CREDS_FILE"
    chmod 600 "$DOCKER_CREDS_FILE"
    DOCKER_ARGS+=(-v "$DOCKER_CREDS_FILE:/root/.claude/.credentials.json:ro")
  else
    echo "WARNING: No ANTHROPIC_API_KEY or OAuth credentials found — Docker Claude may fail to authenticate" >&2
  fi
fi
