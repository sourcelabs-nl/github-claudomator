# Docker Container Reuse

## Purpose
Persistent Docker container lifecycle for pipeline steps, enabling container reuse across worktree-based steps within a single ticket instead of creating ephemeral containers per step.

## Requirements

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

### Requirement: Predictable container naming

Docker containers for worktree steps SHALL be named `automation-<CHANGE_NAME>`, where `CHANGE_NAME` is derived from `derive_names()` in `common.sh`. This naming convention SHALL be used for container creation, reuse detection, and cleanup.

#### Scenario: Container name derived from ticket
- **WHEN** a ticket with issue number 42 and title "Add user auth" is processed
- **THEN** the container name SHALL be `automation-issue-42-add-user-auth`

### Requirement: Container cleanup on ticket lifecycle events

The persistent Docker container SHALL be removed when a ticket is dismissed, restarted, or archived.

#### Scenario: Container removed on restart
- **WHEN** `restart-ticket.sh` runs for a ticket in Docker mode
- **THEN** the script SHALL run `docker rm -f` on the ticket's container after worktree cleanup

#### Scenario: Container removed on dismiss or archive
- **WHEN** a ticket is dismissed or archived
- **THEN** the associated Docker container SHALL be removed if it exists

### Requirement: Orphaned container cleanup on dashboard startup

On dashboard startup, the recovery process SHALL detect and remove Docker containers matching the `automation-*` naming convention that do not correspond to tickets in active worktree states.

#### Scenario: Orphaned container from crashed dashboard
- **WHEN** the dashboard starts and finds a container named `automation-issue-42-add-user-auth` but no ticket in an active state matches issue 42
- **THEN** the container SHALL be removed via `docker rm -f`

#### Scenario: Active ticket container preserved
- **WHEN** the dashboard starts and finds a container named `automation-issue-42-add-user-auth` and a ticket for issue 42 is in `implementing` state
- **THEN** the container SHALL NOT be removed

### Requirement: Credential refresh for persistent containers

Before each `docker exec` into a persistent container, credentials SHALL be re-extracted from the host (macOS Keychain or Linux credentials file) and written to a stable file path within the worktree directory. The file SHALL be bind-mounted into the container at creation time so updates are visible immediately.

#### Scenario: OAuth token refreshed between steps
- **WHEN** a persistent container was created during planning and the OAuth token has been refreshed on the host before implementation starts
- **THEN** the updated credentials SHALL be written to the stable credentials file before `docker exec`
- **AND** the container SHALL see the updated credentials via the bind-mount
