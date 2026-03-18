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
    remote:
      host: "ssh://user@build-server"
      worktree_path: "/tmp/automation-worktrees"
```

#### Scenario: Missing isolation section defaults to sandbox
- **WHEN** `config.yaml` has no `isolation` section
- **THEN** the pipeline SHALL behave as if `isolation.mode: "sandbox"` was set

#### Scenario: Docker config parsed
- **WHEN** `isolation.mode` is `docker`
- **THEN** `isolation.docker.image`, `isolation.docker.cache_mounts`, and `isolation.docker.remote` SHALL be available to scripts

#### Scenario: Remote config absent means local Docker
- **WHEN** `isolation.mode` is `docker` and `isolation.docker.remote` is absent or `host` is empty
- **THEN** Docker runs locally (existing behavior)

#### Scenario: Remote config present enables remote Docker
- **WHEN** `isolation.mode` is `docker` and `isolation.docker.remote.host` is set
- **THEN** Docker runs on the remote host via SSH

### Requirement: Isolation health check in dashboard
The `/api/config` endpoint SHALL return an `isolation` field with the configured mode and health status. The dashboard SHALL display a persistent amber warning banner when no effective isolation is detected.

#### Scenario: Docker mode with remote host unreachable
- **WHEN** isolation mode is `docker` with a remote host configured and `docker -H ssh://host info` fails
- **THEN** the health check SHALL return `{ mode: "docker", healthy: false, warning: "Remote Docker host is not reachable" }`

#### Scenario: Docker mode with remote host healthy
- **WHEN** isolation mode is `docker` with a remote host configured and `docker -H ssh://host info` succeeds
- **THEN** the health check SHALL return `{ mode: "docker", healthy: true }`
