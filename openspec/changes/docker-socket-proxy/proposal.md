## Why

Some repositories that Claudomator processes use Testcontainers for integration tests. Testcontainers requires Docker API access to spin up test dependencies (databases, message brokers, etc.). Currently, Claude containers have no Docker API access, so Testcontainers-based tests fail. Mounting the raw Docker socket would give the agent unrestricted host-level access, undermining the existing hardening. A filtered Docker socket proxy provides the necessary API access while blocking dangerous operations.

## What Changes

- Add a [Tecnativa docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy) sidecar to the Docker Compose stack, with the real Docker socket mounted only into the proxy container
- Configure Claude containers to connect via `DOCKER_HOST=tcp://socket-proxy:2375` instead of mounting `/var/run/docker.sock`
- Allow only the Docker API endpoints Testcontainers needs: containers, images, networks, volumes, and log streaming
- Deny dangerous operations: exec, privileged containers, host bind mounts, swarm, and secrets
- Make the socket proxy opt-in via `config.yaml` so repos that don't need Docker API access are unaffected
- Extend `docker-exec.sh` to pass `DOCKER_HOST` into Claude containers when the proxy is enabled
- Provide `socket-proxy-start.sh` and `socket-proxy-stop.sh` scripts for bare-metal deployments that don't use Docker Compose

## Capabilities

### New Capabilities
- `docker-socket-proxy`: Docker API filtering via socket proxy sidecar, configuration, and integration with Claude containers for Testcontainers support

### Modified Capabilities
- `isolation-modes`: Add `docker.socket_proxy` configuration section and `DOCKER_HOST` propagation to Claude containers
- `docker-container-reuse`: Pass `DOCKER_HOST` environment variable into persistent containers when socket proxy is enabled

## Impact

- **Docker Compose**: New `socket-proxy` service added, Claude containers join the internal network to reach it
- **`docker-exec.sh`**: Passes `DOCKER_HOST` env var when proxy is configured
- **`config.yaml`**: New `isolation.docker.socket_proxy` section (enabled/disabled, allowed endpoints)
- **`runner.ts` / `config.ts`**: Parse and propagate socket proxy configuration
- **Security**: Docker API access is filtered, not open. The proxy denies exec, privileged, and host mount operations by default
