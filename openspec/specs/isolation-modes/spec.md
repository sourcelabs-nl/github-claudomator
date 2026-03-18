# Isolation Modes

## Purpose
Configurable isolation strategy for headless Claude Code invocations, supporting sandbox (OS-level), Docker (container), or no isolation, with dashboard health warnings.

## Requirements

### Requirement: Configurable isolation mode
The pipeline SHALL support three isolation modes configured via `config.yaml` under `isolation.mode`: `sandbox` (OS-level Seatbelt/bubblewrap), `docker` (container isolation), or `none` (no isolation). The default mode SHALL be `sandbox` for backwards compatibility.

#### Scenario: Sandbox mode configured
- **WHEN** `isolation.mode` is `sandbox` or not specified
- **THEN** `claude-stream.sh` SHALL check for sandbox in `~/.claude/settings.json`, inject PATH resolution hints and sandbox prohibition into the prompt, and log a warning if sandbox is not detected

#### Scenario: Docker mode configured
- **WHEN** `isolation.mode` is `docker`
- **THEN** `claude-stream.sh` SHALL wrap the `claude -p` invocation in `docker run` with the working directory bind-mounted, cache directories volume-mounted, and `ANTHROPIC_API_KEY` passed through

#### Scenario: None mode configured
- **WHEN** `isolation.mode` is `none`
- **THEN** `claude-stream.sh` SHALL run `claude -p` directly without sandbox checks, PATH hints, or Docker wrapping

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

### Requirement: Docker image specification
The project SHALL include a `Dockerfile.claude` that builds a container image with Claude Code CLI and common build tools (Node.js, Java, Maven). The image name SHALL be configurable via `isolation.docker.image` in `config.yaml`.

#### Scenario: Default image name
- **WHEN** `isolation.docker.image` is not specified
- **THEN** the default image name SHALL be `automation-claude:latest`

#### Scenario: Custom image name
- **WHEN** `isolation.docker.image` is set to `my-org/claude:v2`
- **THEN** `docker run` SHALL use `my-org/claude:v2`

### Requirement: Isolation health check in dashboard
The `/api/config` endpoint SHALL return an `isolation` field with the configured mode and health status. The dashboard SHALL display a persistent amber warning banner when no effective isolation is detected.

#### Scenario: Sandbox mode without sandbox enabled
- **WHEN** isolation mode is `sandbox` and `~/.claude/settings.json` does not have `sandbox.enabled = true`
- **THEN** the health check SHALL return `{ mode: "sandbox", healthy: false, warning: "Sandbox not enabled in ~/.claude/settings.json" }`

#### Scenario: Sandbox mode with sandbox enabled
- **WHEN** isolation mode is `sandbox` and `~/.claude/settings.json` has `sandbox.enabled = true`
- **THEN** the health check SHALL return `{ mode: "sandbox", healthy: true }`

#### Scenario: Docker mode without Docker available
- **WHEN** isolation mode is `docker` and `docker info` fails
- **THEN** the health check SHALL return `{ mode: "docker", healthy: false, warning: "Docker is not running" }`

#### Scenario: None mode always warns
- **WHEN** isolation mode is `none`
- **THEN** the health check SHALL return `{ mode: "none", healthy: false, warning: "No isolation configured — Claude runs with unrestricted access" }`

#### Scenario: Dashboard displays warning banner
- **WHEN** the isolation health check returns `healthy: false`
- **THEN** the dashboard SHALL display a persistent amber banner with the warning message, dismissible per session

### Requirement: Config schema for isolation
The `config.yaml` SHALL support an `isolation` section with the following structure:

```yaml
isolation:
  mode: "sandbox"  # "sandbox" | "docker" | "none"
  docker:
    image: "automation-claude:latest"
    cache_mounts:
      - "~/.m2:/root/.m2"
      - "~/.npm:/root/.npm"
```

#### Scenario: Missing isolation section defaults to sandbox
- **WHEN** `config.yaml` has no `isolation` section
- **THEN** the pipeline SHALL behave as if `isolation.mode: "sandbox"` was set

#### Scenario: Docker config parsed
- **WHEN** `isolation.mode` is `docker`
- **THEN** `isolation.docker.image` and `isolation.docker.cache_mounts` SHALL be available to `claude-stream.sh`
