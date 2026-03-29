#!/usr/bin/env bash
# Build and execute a Docker-wrapped claude command.
# Sources resolve-credentials.sh for auth handling.
#
# Expects: CLAUDE_CMD array, FIFO path, DOCKER_IMAGE, DOCKER_CACHE_MOUNTS
# Optional: DOCKER_CONTAINER_NAME — if set, uses persistent container (create-or-exec)
# Optional: DOCKER_CAP_DROP_ALL, DOCKER_NO_NEW_PRIVILEGES, DOCKER_READ_ONLY (security flags)
# Optional: DOCKER_MEMORY, DOCKER_CPUS, DOCKER_PIDS_LIMIT (resource limits)
# Optional: DOCKER_PROXY_URL — if set, HTTP_PROXY/HTTPS_PROXY passed to container
# Sets: DOCKER_CREDS_FILE, DOCKER_CLAUDE_DIR, DOCKER_SETTINGS_FILE, DOCKER_HOOK_SCRIPT (for cleanup by caller)
#
# Must be sourced, not executed: source docker-exec.sh

SCRIPT_DIR_DOCKER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

DOCKER_IMAGE="${DOCKER_IMAGE:-automation-claude:latest}"
DOCKER_CACHE_MOUNTS="${DOCKER_CACHE_MOUNTS:-}"

# Create a user-level settings file for the container.
# The tmpfs at /home/claude wipes the image's baked-in settings, so we
# mount this file to restore sandbox disable + add hooks if configured.
create_claude_settings() {
  local settings_file
  settings_file=$(mktemp)
  local hook_url="http://localhost:3000/api/hooks"
  # ISSUE_NUMBER is set by all pipeline scripts as $1
  if [ -n "${ISSUE_NUMBER:-}" ]; then
    hook_url="${hook_url}?issue=${ISSUE_NUMBER}"
  fi

  # Create hook forwarder script (node-based, since curl is not in the image)
  local hook_script
  hook_script=$(mktemp)
  cat > "$hook_script" << 'HOOKEOF'
const http = require("http");
const d = [];
process.stdin.on("data", c => d.push(c));
process.stdin.on("end", () => {
  const body = Buffer.concat(d).toString();
  const req = http.request(process.env.HOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" } });
  req.on("error", () => {});
  req.end(body);
});
HOOKEOF
  # Write hook script path to a temp file so the caller can read it
  # (this function runs in a subshell via $(), so env vars don't propagate)
  echo "$hook_script" > "${settings_file}.hook"

  jq -n '{
    sandbox: {enabled: false},
    hooks: {
      PostToolUse: [{
        hooks: [{
          type: "command",
          command: "node /opt/hook-forwarder.js",
          timeout: 5
        }]
      }]
    }
  }' > "$settings_file"
  echo "$settings_file"
}
DOCKER_SETTINGS_FILE=$(create_claude_settings)
DOCKER_HOOK_SCRIPT=$(cat "${DOCKER_SETTINGS_FILE}.hook" 2>/dev/null)
rm -f "${DOCKER_SETTINGS_FILE}.hook"

# Append security flags, resource limits, and proxy env to DOCKER_ARGS array.
# Reads from environment variables set by runner.ts via isolationEnv().
append_hardening_flags() {
  # Security flags (all default to true when unset)
  if [ "${DOCKER_CAP_DROP_ALL:-true}" = "true" ]; then
    DOCKER_ARGS+=(--cap-drop=ALL)
  fi
  if [ "${DOCKER_NO_NEW_PRIVILEGES:-true}" = "true" ]; then
    DOCKER_ARGS+=(--security-opt=no-new-privileges)
  fi
  if [ "${DOCKER_READ_ONLY:-true}" = "true" ]; then
    DOCKER_ARGS+=(--read-only --tmpfs /tmp:size=512m --tmpfs /home/claude:size=512m,uid=1001,gid=1001)
  fi

  # Resource limits
  if [ -n "${DOCKER_MEMORY:-}" ]; then
    DOCKER_ARGS+=(--memory="$DOCKER_MEMORY")
  fi
  if [ -n "${DOCKER_CPUS:-}" ]; then
    DOCKER_ARGS+=(--cpus="$DOCKER_CPUS")
  fi
  if [ -n "${DOCKER_PIDS_LIMIT:-}" ]; then
    DOCKER_ARGS+=(--pids-limit="$DOCKER_PIDS_LIMIT")
  fi

  # Proxy env vars (set when running inside Docker Compose with squid sidecar)
  if [ -n "${DOCKER_PROXY_URL:-}" ]; then
    DOCKER_ARGS+=(-e "HTTP_PROXY=$DOCKER_PROXY_URL" -e "HTTPS_PROXY=$DOCKER_PROXY_URL")
  fi

  # Hook forwarder script and URL for dashboard tool usage streaming
  if [ -n "${DOCKER_HOOK_SCRIPT:-}" ]; then
    DOCKER_ARGS+=(-v "$DOCKER_HOOK_SCRIPT:/opt/hook-forwarder.js:ro" -e "HOOK_URL=http://host.docker.internal:3000/api/hooks?issue=${ISSUE_NUMBER:-0}")
  fi

  # Docker socket proxy (filtered API access for Testcontainers)
  if [ "${DOCKER_SOCKET_PROXY:-}" = "true" ]; then
    DOCKER_ARGS+=(-e "DOCKER_HOST=tcp://socket-proxy:2375")
    # Compose mode uses DOCKER_COMPOSE_NETWORK, bare-metal uses DOCKER_SOCKET_PROXY_NETWORK
    local proxy_network="${DOCKER_COMPOSE_NETWORK:-${DOCKER_SOCKET_PROXY_NETWORK:-}}"
    if [ -n "$proxy_network" ]; then
      DOCKER_ARGS+=(--network="$proxy_network")
    fi
  fi
}

if [ -n "${DOCKER_CONTAINER_NAME:-}" ]; then
  # --- Persistent container mode (worktree steps) ---

  # Refresh credentials before each exec
  source "$SCRIPT_DIR_DOCKER/resolve-credentials.sh"

  # Check container state
  CONTAINER_RUNNING=$(docker inspect --format='{{.State.Running}}' "$DOCKER_CONTAINER_NAME" 2>/dev/null) || true

  if [ "$CONTAINER_RUNNING" = "true" ]; then
    # Container already running — refresh credentials before exec
    if [ -n "${DOCKER_CREDS_FILE:-}" ]; then
      docker cp "$DOCKER_CREDS_FILE" "$DOCKER_CONTAINER_NAME:/home/claude/.claude/.credentials.json" 2>/dev/null || true
    fi
    docker exec -u claude -w /workspace "$DOCKER_CONTAINER_NAME" "${CLAUDE_CMD[@]}" 2>&2 > "$FIFO" &
  else
    # Remove stopped container if it exists
    docker rm -f "$DOCKER_CONTAINER_NAME" 2>/dev/null || true

    # Build docker run args for persistent container
    DOCKER_ARGS=(docker run -d --user claude --name "$DOCKER_CONTAINER_NAME" -w /workspace -v "$PWD:/workspace")

    # Add security flags first (tmpfs must come before bind mounts that overlay it)
    append_hardening_flags

    # Create a temp directory with claude user settings + credentials, mounted as ~/.claude
    DOCKER_CLAUDE_DIR=$(mktemp -d)
    cp "$DOCKER_SETTINGS_FILE" "$DOCKER_CLAUDE_DIR/settings.json"
    if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
      DOCKER_ARGS+=(-e ANTHROPIC_API_KEY)
    elif [ -n "${DOCKER_CREDS_FILE:-}" ]; then
      cp "$DOCKER_CREDS_FILE" "$DOCKER_CLAUDE_DIR/.credentials.json"
    fi
    # Mount the whole directory so Claude can write session files, caches, etc.
    DOCKER_ARGS+=(-v "$DOCKER_CLAUDE_DIR:/home/claude/.claude")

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

  # Add security flags first (tmpfs must come before bind mounts that overlay it)
  append_hardening_flags

  # Create a temp directory with claude user settings + credentials, mounted as ~/.claude
  DOCKER_CLAUDE_DIR=$(mktemp -d)
  cp "$DOCKER_SETTINGS_FILE" "$DOCKER_CLAUDE_DIR/settings.json"

  # Resolve credentials (API key or OAuth)
  source "$SCRIPT_DIR_DOCKER/resolve-credentials.sh"
  if [ -n "${DOCKER_CREDS_FILE:-}" ]; then
    cp "$DOCKER_CREDS_FILE" "$DOCKER_CLAUDE_DIR/.credentials.json"
  fi
  # Mount the whole directory so Claude can write session files, caches, etc.
  DOCKER_ARGS+=(-v "$DOCKER_CLAUDE_DIR:/home/claude/.claude")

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
