#!/usr/bin/env bash
# Build and execute a Docker-wrapped claude command.
# Sources resolve-credentials.sh for auth handling.
#
# Expects: CLAUDE_CMD array, FIFO path, DOCKER_IMAGE, DOCKER_CACHE_MOUNTS
# Optional: DOCKER_CONTAINER_NAME — if set, uses persistent container (create-or-exec)
# Sets: DOCKER_CREDS_FILE (for cleanup by caller)
#
# Must be sourced, not executed: source docker-exec.sh

SCRIPT_DIR_DOCKER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

DOCKER_IMAGE="${DOCKER_IMAGE:-automation-claude:latest}"
DOCKER_CACHE_MOUNTS="${DOCKER_CACHE_MOUNTS:-}"

if [ -n "${DOCKER_CONTAINER_NAME:-}" ]; then
  # --- Persistent container mode (worktree steps) ---

  # Refresh credentials before each exec
  source "$SCRIPT_DIR_DOCKER/resolve-credentials.sh"

  # Check container state
  CONTAINER_RUNNING=$(docker inspect --format='{{.State.Running}}' "$DOCKER_CONTAINER_NAME" 2>/dev/null) || true

  if [ "$CONTAINER_RUNNING" = "true" ]; then
    # Container already running — exec into it
    docker exec -u claude -w /workspace "$DOCKER_CONTAINER_NAME" "${CLAUDE_CMD[@]}" 2>&2 > "$FIFO" &
  else
    # Remove stopped container if it exists
    docker rm -f "$DOCKER_CONTAINER_NAME" 2>/dev/null || true

    # Build docker run args for persistent container
    DOCKER_ARGS=(docker run -d --user claude --name "$DOCKER_CONTAINER_NAME" -w /workspace -v "$PWD:/workspace")

    # Add credential mounts (DOCKER_ARGS was just initialized, so resolve-credentials.sh
    # already set DOCKER_CREDS_FILE — re-add the mount args)
    if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
      DOCKER_ARGS+=(-e ANTHROPIC_API_KEY)
    elif [ -n "${DOCKER_CREDS_FILE:-}" ]; then
      DOCKER_ARGS+=(-v "$DOCKER_CREDS_FILE:/home/claude/.claude/.credentials.json:ro")
    fi

    # Add cache mounts
    if [ -n "$DOCKER_CACHE_MOUNTS" ]; then
      IFS=',' read -ra MOUNTS <<< "$DOCKER_CACHE_MOUNTS"
      for mount in "${MOUNTS[@]}"; do
        expanded="${mount/#\~/$HOME}"
        DOCKER_ARGS+=(-v "$expanded")
      done
    fi

    DOCKER_ARGS+=("$DOCKER_IMAGE")

    # Create container with sleep infinity
    "${DOCKER_ARGS[@]}" sleep infinity >/dev/null

    # Exec the claude command
    docker exec -u claude -w /workspace "$DOCKER_CONTAINER_NAME" "${CLAUDE_CMD[@]}" 2>&2 > "$FIFO" &
  fi
else
  # --- Ephemeral container mode (assessment) ---
  DOCKER_ARGS=(docker run --rm --user claude -w /workspace -v "$PWD:/workspace")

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
fi
