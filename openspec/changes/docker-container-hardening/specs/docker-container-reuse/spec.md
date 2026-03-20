## MODIFIED Requirements

### Requirement: Persistent container lifecycle for worktree steps

When Docker isolation mode is active, worktree-based pipeline steps (plan, implement, verify, archive, instruct, feedback) SHALL reuse a single long-lived Docker container per ticket instead of creating ephemeral containers per step. The container SHALL be created on the first worktree step and removed on ticket dismiss, restart, or archive. The container SHALL be created with all applicable security flags, resource limits, and proxy environment variables.

#### Scenario: First worktree step creates a persistent container
- **WHEN** a worktree-based step runs in Docker mode and no container exists for the ticket
- **THEN** `docker-exec.sh` SHALL create a detached container with `sleep infinity` as the entrypoint, named `automation-<CHANGE_NAME>`, with the worktree bind-mounted, cache mounts applied, credentials mounted, security flags applied (`--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only`, tmpfs mounts), resource limits applied, and proxy env vars set (if available)
- **AND** SHALL execute the Claude command inside the container via `docker exec`

#### Scenario: Subsequent steps reuse the existing container
- **WHEN** a worktree-based step runs in Docker mode and a running container already exists for the ticket
- **THEN** `docker-exec.sh` SHALL execute the Claude command via `docker exec` into the existing container without creating a new one

#### Scenario: Stopped container is recreated
- **WHEN** a worktree-based step runs in Docker mode and the named container exists but is not running (e.g., Docker daemon was restarted)
- **THEN** `docker-exec.sh` SHALL remove the stopped container and create a fresh one with all security flags and resource limits

#### Scenario: Assessment uses ephemeral containers
- **WHEN** `assess-ticket.sh` runs in Docker mode
- **THEN** `docker-exec.sh` SHALL use ephemeral `docker run --rm` behavior with all security flags and resource limits applied
