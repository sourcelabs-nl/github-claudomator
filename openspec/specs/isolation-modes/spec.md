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
- **WHEN** `isolation.docker.cache_mounts` contains entries like `~/.m2:/home/claude/.m2`
- **THEN** each entry is passed as a `-v` flag to the Docker container

#### Scenario: API key passed through
- **WHEN** `claude-stream.sh` runs in Docker mode and `ANTHROPIC_API_KEY` is set
- **THEN** `ANTHROPIC_API_KEY` is passed to the container via `-e ANTHROPIC_API_KEY`

#### Scenario: OAuth credentials passed through
- **WHEN** `claude-stream.sh` runs in Docker mode and no `ANTHROPIC_API_KEY` is set
- **THEN** OAuth credentials SHALL be extracted from macOS Keychain or `~/.claude/.credentials.json` and mounted into the container at `/home/claude/.claude/.credentials.json`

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
The project SHALL include a `Dockerfile.claude` that builds a container image with Claude Code CLI and common build tools (Node.js, Java, Maven). The image SHALL include a non-root `claude` user because the Claude CLI refuses `--dangerously-skip-permissions` when running as root. All `docker run` and `docker exec` commands SHALL use `--user claude`. The image name SHALL be configurable via `isolation.docker.image` in `config.yaml`.

#### Scenario: Non-root user required
- **WHEN** the isolation container runs
- **THEN** the Claude CLI process SHALL run as the `claude` user (not root)
- **AND** credentials are mounted at `/home/claude/.claude/` and caches at `/home/claude/.m2/`, `/home/claude/.npm/`

#### Scenario: Sandbox disabled inside container
- **WHEN** the isolation container image is built
- **THEN** `/home/claude/.claude/settings.json` SHALL contain `{"sandbox":{"enabled":false}}`
- **AND** the Claude CLI SHALL not attempt to use bubblewrap or other OS-level sandboxing inside the container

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

#### Scenario: None mode warns on bare metal
- **WHEN** isolation mode is `none` and `RUNNING_IN_DOCKER` is not set
- **THEN** the health check SHALL return `{ mode: "none", healthy: false, warning: "No isolation configured — Claude runs with unrestricted access" }`

#### Scenario: None mode healthy inside Docker container
- **WHEN** isolation mode is `none` and `RUNNING_IN_DOCKER` is `true`
- **THEN** the health check SHALL return `{ mode: "none", healthy: true }` because the container itself provides isolation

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
      - "~/.m2:/home/claude/.m2"
      - "~/.npm:/home/claude/.npm"
```

#### Scenario: ISOLATION_MODE env var overrides config
- **WHEN** the `ISOLATION_MODE` environment variable is set
- **THEN** it SHALL take precedence over the `isolation.mode` value in `config.yaml`

#### Scenario: Missing isolation section defaults to sandbox
- **WHEN** `config.yaml` has no `isolation` section and no `ISOLATION_MODE` env var is set
- **THEN** the pipeline SHALL behave as if `isolation.mode: "sandbox"` was set

#### Scenario: Docker config parsed
- **WHEN** `isolation.mode` is `docker`
- **THEN** `isolation.docker.image` and `isolation.docker.cache_mounts` SHALL be available to `claude-stream.sh`

### Requirement: Docker build excludes host-specific artifacts
The project SHALL include a `.dockerignore` file that prevents host-built native modules and runtime data from being copied into the Docker image. This prevents architecture mismatches (e.g., macOS Mach-O binaries in a Linux container).

#### Scenario: Host node_modules excluded from build
- **WHEN** `docker build` runs
- **THEN** `node_modules`, `dashboard/node_modules`, and `dashboard/.next` SHALL be excluded
- **AND** the Dockerfile's `npm ci` builds native modules for the container's architecture

#### Scenario: Runtime data excluded from build
- **WHEN** `docker build` runs
- **THEN** `data/`, `work/`, and `*.db*` files SHALL be excluded from the image
- **AND** these directories are provided at runtime via volume mounts

### Requirement: Docker Compose mounts build tool caches
The `docker-compose.yml` SHALL mount the host's build tool cache directories into the container so that dependencies are shared and cached across container restarts.

#### Scenario: Maven cache shared between host and container
- **WHEN** the container runs via `docker compose up`
- **THEN** `~/.m2` on the host is mounted at `/home/claude/.m2` in the container
- **AND** Maven builds inside the container reuse cached dependencies from the host

#### Scenario: npm cache shared between host and container
- **WHEN** the container runs via `docker compose up`
- **THEN** `~/.npm` on the host is mounted at `/home/claude/.npm` in the container
- **AND** npm installs inside the container reuse cached packages from the host
