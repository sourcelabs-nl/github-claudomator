#!/usr/bin/env bash
# Resolve Claude Code credentials for Docker containers.
# Extracts OAuth tokens from macOS Keychain or Linux credentials file.
#
# When DOCKER_CONTAINER_NAME is set (persistent container mode), uses a stable
# credentials file at $WORKTREE_DIR/.docker-creds.json instead of mktemp.
# This allows credential refresh between docker exec calls.
#
# Sets: DOCKER_CREDS_FILE (path to creds file, empty if using API key or not found)
# Appends to: DOCKER_ARGS array (only in ephemeral mode)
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
    if [ -n "${DOCKER_CONTAINER_NAME:-}" ] && [ -n "${WORKTREE_DIR:-}" ]; then
      # Persistent container: use stable path in worktree dir
      DOCKER_CREDS_FILE="$WORKTREE_DIR/.docker-creds.json"
    else
      # Ephemeral container: use temp file
      DOCKER_CREDS_FILE=$(mktemp)
    fi
    echo "$CREDS" > "$DOCKER_CREDS_FILE"
    chmod 600 "$DOCKER_CREDS_FILE"
    DOCKER_ARGS+=(-v "$DOCKER_CREDS_FILE:/home/claude/.claude/.credentials.json:ro")
  else
    echo "WARNING: No ANTHROPIC_API_KEY or OAuth credentials found — Docker Claude may fail to authenticate" >&2
  fi
fi
