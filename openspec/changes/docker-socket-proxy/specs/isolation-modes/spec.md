## MODIFIED Requirements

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
    security:
      cap_drop_all: true
      no_new_privileges: true
      read_only: true
    resources:
      memory: "4g"
      cpus: "2"
      pids_limit: 256
    socket_proxy:
      enabled: false              # default: false (opt-in)
```

#### Scenario: ISOLATION_MODE env var overrides config
- **WHEN** the `ISOLATION_MODE` environment variable is set
- **THEN** it SHALL take precedence over the `isolation.mode` value in `config.yaml`

#### Scenario: Missing isolation section defaults to sandbox
- **WHEN** `config.yaml` has no `isolation` section and no `ISOLATION_MODE` env var is set
- **THEN** the pipeline SHALL behave as if `isolation.mode: "sandbox"` was set

#### Scenario: Docker config parsed
- **WHEN** `isolation.mode` is `docker`
- **THEN** `isolation.docker.image`, `isolation.docker.cache_mounts`, `isolation.docker.security`, `isolation.docker.resources`, and `isolation.docker.socket_proxy` SHALL be available to `claude-stream.sh`

#### Scenario: Socket proxy disabled by default
- **WHEN** `isolation.docker.socket_proxy` is not specified
- **THEN** the pipeline SHALL behave as if `socket_proxy.enabled: false`

#### Scenario: Socket proxy enabled
- **WHEN** `isolation.docker.socket_proxy.enabled` is `true`
- **THEN** `runner.ts` SHALL propagate `DOCKER_SOCKET_PROXY=true` to the script environment via `isolationEnv()`

#### Scenario: Socket proxy config propagated in Compose mode
- **WHEN** `isolation.docker.socket_proxy.enabled` is `true` and `COMPOSE_PROJECT_NAME` or equivalent is available
- **THEN** `docker-exec.sh` SHALL receive `DOCKER_SOCKET_PROXY=true` and `DOCKER_COMPOSE_NETWORK` environment variables

#### Scenario: Socket proxy config propagated in bare-metal mode
- **WHEN** `isolation.docker.socket_proxy.enabled` is `true` and no Compose environment is detected
- **THEN** `docker-exec.sh` SHALL receive `DOCKER_SOCKET_PROXY=true` and `DOCKER_SOCKET_PROXY_NETWORK=automation-proxy` environment variables
