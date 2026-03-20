## ADDED Requirements

### Requirement: Docker socket proxy sidecar filters API access
The Docker Compose stack SHALL include a Tecnativa docker-socket-proxy service that exposes a filtered Docker API over TCP. The real Docker socket (`/var/run/docker.sock`) SHALL be mounted only into the proxy container. Claude containers SHALL NOT have direct access to the Docker socket.

#### Scenario: Socket proxy service defined in Compose
- **WHEN** `docker compose up` is run
- **THEN** a `socket-proxy` service SHALL start based on the `tecnativa/docker-socket-proxy` image
- **AND** the service SHALL mount `/var/run/docker.sock` read-only from the host
- **AND** the service SHALL listen on port 2375 on the internal network

#### Scenario: Socket proxy joins internal network
- **WHEN** the `socket-proxy` service starts
- **THEN** it SHALL be connected to the `internal` network
- **AND** it SHALL NOT be connected to the `external` network or expose ports to the host

### Requirement: Proxy allows only Testcontainers-required endpoints
The socket proxy SHALL allow Docker API endpoints required by Testcontainers and deny all other endpoints by default. Allowed endpoints: containers, images, networks, volumes. Denied endpoints: exec, swarm, secrets, configs, services, tasks, nodes, builds, commits, plugins.

#### Scenario: Container operations allowed
- **WHEN** a Claude container sends a Docker API request to create, start, stop, inspect, remove, or stream logs from a container
- **THEN** the socket proxy SHALL forward the request to the Docker daemon
- **AND** the response SHALL be returned to the Claude container

#### Scenario: Image pull allowed
- **WHEN** a Claude container sends a Docker API request to pull or inspect an image
- **THEN** the socket proxy SHALL forward the request to the Docker daemon

#### Scenario: Network operations allowed
- **WHEN** a Claude container sends a Docker API request to create, inspect, or remove a network
- **THEN** the socket proxy SHALL forward the request to the Docker daemon

#### Scenario: Volume operations allowed
- **WHEN** a Claude container sends a Docker API request to create, inspect, or remove a volume
- **THEN** the socket proxy SHALL forward the request to the Docker daemon

#### Scenario: Exec denied
- **WHEN** a Claude container sends a Docker API request to exec into a container
- **THEN** the socket proxy SHALL reject the request

#### Scenario: Privileged container creation denied
- **WHEN** a Claude container sends a Docker API request to create a privileged container
- **THEN** the socket proxy SHALL reject the request via the `ALLOW_PRIVILEGED` setting (disabled by default)

#### Scenario: Swarm and secrets denied
- **WHEN** a Claude container sends a Docker API request to swarm, secrets, configs, services, tasks, or nodes endpoints
- **THEN** the socket proxy SHALL reject the request

### Requirement: Socket proxy image version pinned
The `docker-compose.yml` SHALL pin the socket proxy image to a specific version tag, not `latest`, to prevent unexpected behavior from upstream changes.

#### Scenario: Version pinned in Compose
- **WHEN** the `socket-proxy` service is defined in `docker-compose.yml`
- **THEN** the image SHALL use a specific version tag (e.g., `tecnativa/docker-socket-proxy:0.3`)

### Requirement: Claude containers connect via DOCKER_HOST
When the socket proxy is enabled, Claude containers SHALL connect to the Docker API via `DOCKER_HOST=tcp://socket-proxy:2375` environment variable. The Testcontainers library and Docker CLI both respect this variable.

#### Scenario: DOCKER_HOST passed to persistent container
- **WHEN** `docker-exec.sh` creates a persistent container and the socket proxy is enabled
- **THEN** the container SHALL receive `-e DOCKER_HOST=tcp://socket-proxy:2375`

#### Scenario: DOCKER_HOST passed to ephemeral container
- **WHEN** `docker-exec.sh` creates an ephemeral container and the socket proxy is enabled
- **THEN** the container SHALL receive `-e DOCKER_HOST=tcp://socket-proxy:2375`

#### Scenario: No DOCKER_HOST when proxy disabled
- **WHEN** `docker-exec.sh` creates a container and the socket proxy is not enabled
- **THEN** the container SHALL NOT receive a `DOCKER_HOST` environment variable

### Requirement: Claude containers join the proxy network
When the socket proxy is enabled, Claude containers (both persistent and ephemeral) SHALL be connected to the Docker network where the socket proxy is running, so they can reach it by container name.

#### Scenario: Container connected to Compose internal network
- **WHEN** `docker-exec.sh` creates a container and `DOCKER_COMPOSE_NETWORK` is set
- **THEN** the container SHALL include `--network=$DOCKER_COMPOSE_NETWORK` in the docker run args

#### Scenario: Container connected to bare-metal proxy network
- **WHEN** `docker-exec.sh` creates a container and `DOCKER_SOCKET_PROXY_NETWORK` is set (bare-metal mode)
- **THEN** the container SHALL include `--network=$DOCKER_SOCKET_PROXY_NETWORK` in the docker run args

#### Scenario: Service name resolution works
- **WHEN** a Claude container on the proxy network resolves `socket-proxy`
- **THEN** it SHALL resolve to the socket proxy container's IP on that network

### Requirement: Bare-metal socket proxy lifecycle scripts
The project SHALL include scripts to start and stop the socket proxy for bare-metal deployments (without Docker Compose).

#### Scenario: Start script creates network and proxy container
- **WHEN** `scripts/socket-proxy-start.sh` is executed
- **THEN** it SHALL create a Docker network named `automation-proxy` if it does not exist
- **AND** it SHALL start a container named `socket-proxy` on that network using the same Tecnativa image and endpoint configuration as the Compose setup
- **AND** it SHALL mount `/var/run/docker.sock` read-only

#### Scenario: Start script is idempotent
- **WHEN** `scripts/socket-proxy-start.sh` is executed and the proxy container is already running
- **THEN** it SHALL print a message indicating the proxy is already running and exit successfully

#### Scenario: Stop script removes proxy container and network
- **WHEN** `scripts/socket-proxy-stop.sh` is executed
- **THEN** it SHALL stop and remove the `socket-proxy` container
- **AND** it SHALL remove the `automation-proxy` network if no other containers are connected to it

#### Scenario: Stop script is idempotent
- **WHEN** `scripts/socket-proxy-stop.sh` is executed and the proxy is not running
- **THEN** it SHALL exit successfully without error
