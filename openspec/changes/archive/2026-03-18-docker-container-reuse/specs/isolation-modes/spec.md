## MODIFIED Requirements

### Requirement: Docker execution wraps claude invocation
When Docker mode is active, `claude-stream.sh` SHALL execute `claude -p` inside a Docker container. For worktree-based steps with `DOCKER_CONTAINER_NAME` set, the container SHALL be a persistent named container reused across steps. For steps without `DOCKER_CONTAINER_NAME` (e.g., assessment), the container SHALL be ephemeral (`docker run --rm`). The container SHALL have the current working directory (worktree) bind-mounted, build cache directories volume-mounted as configured in `isolation.docker.cache_mounts`, and credentials (API key or OAuth) passed through.

#### Scenario: Worktree bind-mounted as working directory
- **WHEN** `claude-stream.sh` runs in Docker mode
- **THEN** the current directory is bind-mounted to `/workspace` inside the container and set as the working directory

#### Scenario: Cache mounts applied
- **WHEN** `isolation.docker.cache_mounts` contains entries like `~/.m2:/root/.m2`
- **THEN** each entry is passed as a `-v` flag to the Docker container

#### Scenario: API key passed through
- **WHEN** `claude-stream.sh` runs in Docker mode and `ANTHROPIC_API_KEY` is set
- **THEN** `ANTHROPIC_API_KEY` is passed to the container via `-e ANTHROPIC_API_KEY`

#### Scenario: OAuth credentials passed through
- **WHEN** `claude-stream.sh` runs in Docker mode and no `ANTHROPIC_API_KEY` is set
- **THEN** OAuth credentials SHALL be extracted from macOS Keychain or `~/.claude/.credentials.json` and mounted into the container at `/root/.claude/.credentials.json`

#### Scenario: Streaming output works through Docker
- **WHEN** Claude produces streaming JSON output inside the container
- **THEN** stdout and stderr pass through Docker to the host process, and the FIFO-based streaming in `claude-stream.sh` works unchanged

#### Scenario: Persistent container used for worktree steps
- **WHEN** `DOCKER_CONTAINER_NAME` is set and the named container is running
- **THEN** `docker exec` SHALL be used instead of `docker run`

#### Scenario: Ephemeral container used when no name set
- **WHEN** `DOCKER_CONTAINER_NAME` is not set
- **THEN** `docker run --rm` SHALL be used (existing behavior)
