#!/usr/bin/env bash
# Stop the Docker socket proxy for bare-metal deployments.
# Removes the proxy container and network (if empty).
# Idempotent: safe to run if already stopped.
set -euo pipefail

PROXY_CONTAINER="socket-proxy"
PROXY_NETWORK="automation-proxy"

# Stop and remove proxy container
if docker inspect "$PROXY_CONTAINER" &>/dev/null; then
  echo "Stopping socket proxy..."
  docker rm -f "$PROXY_CONTAINER"
else
  echo "Socket proxy is not running."
fi

# Remove network if it exists and has no connected containers
if docker network inspect "$PROXY_NETWORK" &>/dev/null; then
  CONNECTED=$(docker network inspect "$PROXY_NETWORK" --format='{{len .Containers}}')
  if [ "$CONNECTED" = "0" ]; then
    echo "Removing network: $PROXY_NETWORK"
    docker network rm "$PROXY_NETWORK"
  else
    echo "Network $PROXY_NETWORK still has $CONNECTED connected container(s), skipping removal."
  fi
fi

echo "Done."
