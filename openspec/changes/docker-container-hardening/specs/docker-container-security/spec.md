## ADDED Requirements

### Requirement: Containers drop all Linux capabilities

All Claude containers SHALL be created with `--cap-drop=ALL`, removing all Linux capabilities. No capabilities SHALL be added back unless explicitly configured.

#### Scenario: Capabilities dropped on persistent container
- **WHEN** a persistent Claude container is created via `docker-exec.sh`
- **THEN** `--cap-drop=ALL` SHALL be passed to `docker run`

#### Scenario: Capabilities dropped on ephemeral container
- **WHEN** an ephemeral Claude container is created for assessment
- **THEN** `--cap-drop=ALL` SHALL be passed to `docker run`

### Requirement: Containers prevent privilege escalation

All Claude containers SHALL be created with `--security-opt=no-new-privileges`, preventing any process from gaining additional privileges via setuid binaries or other mechanisms.

#### Scenario: No-new-privileges set on container creation
- **WHEN** a Claude container is created via `docker-exec.sh`
- **THEN** `--security-opt=no-new-privileges` SHALL be passed to `docker run`

### Requirement: Containers use read-only root filesystem

All Claude containers SHALL be created with `--read-only`, making the container's root filesystem read-only. Writable paths SHALL be provided via tmpfs mounts.

#### Scenario: Read-only filesystem with tmpfs mounts
- **WHEN** a Claude container is created via `docker-exec.sh`
- **THEN** `--read-only` SHALL be passed to `docker run`
- **AND** `--tmpfs /tmp:size=512m` SHALL be mounted for build tool temp files
- **AND** `--tmpfs /home/claude:size=512m` SHALL be mounted for Claude local state

#### Scenario: Volume mounts remain writable
- **WHEN** a Claude container runs with `--read-only`
- **THEN** the worktree mount (`/workspace`) SHALL remain writable
- **AND** cache mounts (`.m2`, `.npm`) SHALL remain writable
- **AND** credentials mount SHALL remain read-only (existing behavior)

### Requirement: Containers have resource limits

All Claude containers SHALL be created with configurable resource limits for memory, CPU, and process count.

#### Scenario: Default resource limits applied
- **WHEN** a Claude container is created and `isolation.docker.resources` is not configured
- **THEN** `--memory=4g` SHALL be applied
- **AND** `--cpus=2` SHALL be applied
- **AND** `--pids-limit=256` SHALL be applied

#### Scenario: Custom resource limits from config
- **WHEN** `config.yaml` contains:
  ```yaml
  isolation:
    docker:
      resources:
        memory: "8g"
        cpus: "4"
        pids_limit: 512
  ```
- **THEN** `--memory=8g`, `--cpus=4`, and `--pids-limit=512` SHALL be applied

### Requirement: Security settings are configurable

All container security flags SHALL be configurable via `config.yaml` under `isolation.docker.security`, with secure defaults.

#### Scenario: Default security settings
- **WHEN** `isolation.docker.security` is not configured
- **THEN** all security flags SHALL default to enabled: `cap_drop_all: true`, `no_new_privileges: true`, `read_only: true`

#### Scenario: Security flag disabled via config
- **WHEN** `config.yaml` contains:
  ```yaml
  isolation:
    docker:
      security:
        read_only: false
  ```
- **THEN** `--read-only` SHALL NOT be passed to `docker run`
- **AND** other security flags SHALL remain at their defaults (enabled)
