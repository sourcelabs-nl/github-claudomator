## Context

Claudomator runs Claude agents inside hardened Docker containers with dropped capabilities, read-only root filesystem, and a Squid forward proxy for network egress filtering. Some target repositories use Testcontainers for integration tests, which requires Docker API access to create and manage test containers (databases, message brokers, etc.).

Currently, Claude containers have no Docker API access. The straightforward solution of mounting `/var/run/docker.sock` would give the agent unrestricted control over the Docker daemon, including the ability to create privileged containers, mount host directories, and exec into other containers. This undermines the existing hardening.

## Goals / Non-Goals

**Goals:**
- Enable Testcontainers-based integration tests inside Claude containers
- Filter Docker API access to only the endpoints Testcontainers requires
- Deny dangerous Docker operations (exec, privileged, host mounts, swarm)
- Make Docker API access opt-in per deployment, not on by default
- Integrate with existing Docker Compose sidecar pattern (like Squid)

**Non-Goals:**
- Supporting arbitrary Docker workflows beyond Testcontainers (e.g., building images with `docker build`)
- Docker-in-Docker (the socket proxy creates sibling containers, not nested ones)
- Per-repo or per-ticket granularity for API filtering (one proxy config per deployment)
- Running Testcontainers Cloud (SaaS) as an alternative

## Decisions

### Decision 1: Tecnativa docker-socket-proxy as the filtering layer

Use the [Tecnativa docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy) (based on haproxy) to expose a filtered Docker API over TCP.

**Why this over alternatives:**
- Mature, widely used in CI environments (10k+ GitHub stars)
- Simple environment variable configuration for endpoint allow/deny
- Lightweight haproxy-based, minimal resource overhead
- Already follows our sidecar pattern (like Squid for network filtering)

**Alternative considered: Custom iptables/seccomp filtering.** Too fragile, Docker API evolves, and iptables doesn't work on macOS Docker Desktop.

**Alternative considered: Mounting socket with read-only flag.** Docker socket doesn't support read-only in a meaningful way. All API calls go through the same socket regardless of the mount flag.

### Decision 2: Socket proxy as a Compose sidecar, not embedded in Claude containers

The socket proxy runs as a separate Docker Compose service. Claude containers connect to it via `DOCKER_HOST=tcp://socket-proxy:2375` over the internal network.

**Why:** Same architecture as Squid. The proxy has the real socket, Claude containers only have TCP access to the filtered API. If the agent escapes the proxy's filtering, it still can't reach the real socket.

### Decision 3: Opt-in via config.yaml

Docker API access is disabled by default. Operators enable it by setting `isolation.docker.socket_proxy.enabled: true` in `config.yaml`. This means repos that don't use Testcontainers get no Docker API exposure at all.

### Decision 4: Allow containers, images, networks, volumes; deny exec, privileged, swarm

Testcontainers needs:
- **CONTAINERS**: create, start, stop, inspect, remove, logs, wait
- **IMAGES**: pull images for test dependencies
- **NETWORKS**: create/inspect/remove for test container networking
- **VOLUMES**: create/remove for test data

Testcontainers does NOT need:
- **EXEC**: no need to exec into test containers
- **ALLOW_PRIVILEGED**: test containers should never be privileged
- **SWARM, SECRETS, CONFIGS, SERVICES, TASKS, NODES**: not used

The proxy environment variables map directly to these: `CONTAINERS=1`, `IMAGES=1`, `NETWORKS=1`, `VOLUMES=1`, everything else defaults to 0 (denied).

### Decision 5: Pass DOCKER_HOST, not the socket, into Claude containers

`docker-exec.sh` passes `DOCKER_HOST=tcp://socket-proxy:2375` as an environment variable. The Testcontainers library and Docker CLI both respect this variable. No socket mount needed.

For this to work, Claude containers must be on the same Docker network as the socket proxy (the `internal` network from Compose).

### Decision 6: Connect Claude containers to the internal Compose network

When running in Compose mode with the socket proxy enabled, `docker-exec.sh` adds `--network=<compose-internal-network>` to the container creation args. This allows Claude containers to reach both the Squid proxy (for HTTP) and the socket proxy (for Docker API) via service names.

The network name follows Docker Compose convention: `<project>_internal`. The project name is derived from the directory name or `COMPOSE_PROJECT_NAME`.

### Decision 7: Bare-metal socket proxy via helper scripts

For bare-metal deployments (running Claudomator directly on the host, not via Compose), a pair of scripts manage the socket proxy lifecycle:

- `scripts/socket-proxy-start.sh`: Creates a dedicated Docker network (`automation-proxy`) if it doesn't exist, then starts the socket proxy container on that network with the same Tecnativa image and endpoint configuration as the Compose setup.
- `scripts/socket-proxy-stop.sh`: Stops and removes the socket proxy container and the network.

When `socket_proxy.enabled: true` on bare metal, `runner.ts` detects that `DOCKER_COMPOSE_NETWORK` is not set (no Compose environment) and falls back to `DOCKER_SOCKET_PROXY_NETWORK=automation-proxy`. `docker-exec.sh` uses whichever network variable is present.

**Why separate scripts instead of auto-starting in the dashboard:**
- The proxy needs the Docker socket, which is a security-sensitive resource. Starting it should be an explicit operator action, not something the dashboard does silently.
- Scripts are easy to integrate into systemd, launchd, or other init systems.
- Matches the existing `start.sh`/`stop.sh` pattern for the dashboard itself.

## Risks / Trade-offs

**[Risk] Testcontainers creates containers that bypass Squid proxy** → Test containers spawned via the socket proxy are sibling containers on the host, not children of the Claude container. They won't automatically route through Squid. Mitigation: Testcontainers tests typically use localhost networking to talk to test containers, so outbound internet access from test containers is not needed. If it becomes an issue, test containers could be connected to the Compose internal network in a future change.

**[Risk] Socket proxy version compatibility** → The Tecnativa image is actively maintained but pinning to a specific version is important. Mitigation: Pin to a specific tag in `docker-compose.yml`, not `latest`.

**[Risk] Claude agent could abuse allowed endpoints** → With `CONTAINERS=1`, the agent could create many containers, consuming host resources. Mitigation: The existing per-container resource limits (memory, CPU, pids) don't apply to sibling containers created via the API. This is an accepted limitation for now; the pids_limit on the Claude container itself prevents fork bombs within it, and Docker Desktop's VM has its own resource ceiling.

**[Trade-off] Two networking paths** → Compose mode uses the Compose internal network, bare-metal mode uses a manually created `automation-proxy` network. The proxy container and endpoint config are identical in both cases, only the network plumbing differs. This adds a small maintenance surface but avoids requiring Compose for development setups.
