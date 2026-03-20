#!/usr/bin/env bash
# Start the Docker socket proxy for bare-metal deployments.
# Creates a dedicated network and runs the proxy container with filtered API access.
# Idempotent: safe to run if already started.
set -euo pipefail

PROXY_CONTAINER="socket-proxy"
PROXY_NETWORK="automation-proxy"
PROXY_IMAGE="tecnativa/docker-socket-proxy:0.3"

# Check if proxy is already running
if docker inspect --format='{{.State.Running}}' "$PROXY_CONTAINER" 2>/dev/null | grep -q "true"; then
  echo "Socket proxy is already running."
  exit 0
fi

# Remove stopped container if it exists
docker rm -f "$PROXY_CONTAINER" 2>/dev/null || true

# Create network if it doesn't exist
if ! docker network inspect "$PROXY_NETWORK" &>/dev/null; then
  echo "Creating network: $PROXY_NETWORK"
  docker network create --internal "$PROXY_NETWORK"
fi

# Start proxy container with same config as docker-compose.yml
echo "Starting socket proxy..."
docker run -d \
  --name "$PROXY_CONTAINER" \
  --network "$PROXY_NETWORK" \
  --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -e CONTAINERS=1 \
  -e IMAGES=1 \
  -e NETWORKS=1 \
  -e VOLUMES=1 \
  "$PROXY_IMAGE"

echo "Socket proxy started on network: $PROXY_NETWORK"
