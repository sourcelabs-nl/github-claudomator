#!/usr/bin/env bash
# Build and execute a Docker-wrapped claude command.
# Sources resolve-credentials.sh for auth handling.
#
# Expects: CLAUDE_CMD array, FIFO path, DOCKER_IMAGE, DOCKER_CACHE_MOUNTS
# Sets: DOCKER_CREDS_FILE (for cleanup by caller)
#
# Must be sourced, not executed: source docker-exec.sh

SCRIPT_DIR_DOCKER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

DOCKER_IMAGE="${DOCKER_IMAGE:-automation-claude:latest}"
DOCKER_CACHE_MOUNTS="${DOCKER_CACHE_MOUNTS:-}"

DOCKER_ARGS=(docker run --rm -w /workspace -v "$PWD:/workspace")

# Resolve credentials (API key or OAuth)
source "$SCRIPT_DIR_DOCKER/resolve-credentials.sh"

# Add cache mounts from comma-separated DOCKER_CACHE_MOUNTS
if [ -n "$DOCKER_CACHE_MOUNTS" ]; then
  IFS=',' read -ra MOUNTS <<< "$DOCKER_CACHE_MOUNTS"
  for mount in "${MOUNTS[@]}"; do
    expanded="${mount/#\~/$HOME}"
    DOCKER_ARGS+=(-v "$expanded")
  done
fi

DOCKER_ARGS+=("$DOCKER_IMAGE")
"${DOCKER_ARGS[@]}" "${CLAUDE_CMD[@]}" 2>&2 > "$FIFO" &
