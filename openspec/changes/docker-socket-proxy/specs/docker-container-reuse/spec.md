## MODIFIED Requirements

### Requirement: Persistent container lifecycle for worktree steps

When Docker isolation mode is active, worktree-based pipeline steps (plan, implement, verify, archive, instruct, feedback) SHALL reuse a single long-lived Docker container per ticket instead of creating ephemeral containers per step. The container SHALL be created on the first worktree step and removed on ticket dismiss, restart, or archive.

#### Scenario: First worktree step creates a persistent container
- **WHEN** a worktree-based step runs in Docker mode and no container exists for the ticket
- **THEN** `docker-exec.sh` SHALL create a detached container with `sleep infinity` as the entrypoint, named `automation-<CHANGE_NAME>`, with the worktree bind-mounted, cache mounts applied, and credentials mounted
- **AND** SHALL execute the Claude command inside the container via `docker exec`

#### Scenario: Subsequent steps reuse the existing container
- **WHEN** a worktree-based step runs in Docker mode and a running container already exists for the ticket
- **THEN** `docker-exec.sh` SHALL execute the Claude command via `docker exec` into the existing container without creating a new one

#### Scenario: Stopped container is recreated
- **WHEN** a worktree-based step runs in Docker mode and the named container exists but is not running (e.g., Docker daemon was restarted)
- **THEN** `docker-exec.sh` SHALL remove the stopped container and create a fresh one

#### Scenario: Assessment uses ephemeral containers
- **WHEN** `assess-ticket.sh` runs in Docker mode
- **THEN** `docker-exec.sh` SHALL use ephemeral `docker run --rm` behavior (no `DOCKER_CONTAINER_NAME` set)

#### Scenario: DOCKER_HOST passed to persistent container when socket proxy enabled
- **WHEN** a persistent container is created and `DOCKER_SOCKET_PROXY=true`
- **THEN** the container SHALL receive `-e DOCKER_HOST=tcp://socket-proxy:2375`
- **AND** the container SHALL be connected to the Compose internal network via `--network`

#### Scenario: Persistent container exec inherits DOCKER_HOST
- **WHEN** `docker exec` runs against an existing persistent container that was created with `DOCKER_HOST`
- **THEN** the `DOCKER_HOST` environment variable SHALL already be present in the container environment from creation time
- **AND** no additional flags are needed on the `docker exec` command
