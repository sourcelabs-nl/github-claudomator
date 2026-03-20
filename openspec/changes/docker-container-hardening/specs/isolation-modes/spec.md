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
      cap_drop_all: true          # default: true
      no_new_privileges: true     # default: true
      read_only: true             # default: true
    resources:
      memory: "4g"                # default: "4g"
      cpus: "2"                   # default: "2"
      pids_limit: 256             # default: 256
```

#### Scenario: ISOLATION_MODE env var overrides config
- **WHEN** the `ISOLATION_MODE` environment variable is set
- **THEN** it SHALL take precedence over the `isolation.mode` value in `config.yaml`

#### Scenario: Missing isolation section defaults to sandbox
- **WHEN** `config.yaml` has no `isolation` section and no `ISOLATION_MODE` env var is set
- **THEN** the pipeline SHALL behave as if `isolation.mode: "sandbox"` was set

#### Scenario: Docker config parsed
- **WHEN** `isolation.mode` is `docker`
- **THEN** `isolation.docker.image`, `isolation.docker.cache_mounts`, `isolation.docker.security`, and `isolation.docker.resources` SHALL be available to `docker-exec.sh`

#### Scenario: Security defaults applied when section omitted
- **WHEN** `isolation.mode` is `docker` and `isolation.docker.security` is not present
- **THEN** all security flags SHALL default to `true`

#### Scenario: Resource defaults applied when section omitted
- **WHEN** `isolation.mode` is `docker` and `isolation.docker.resources` is not present
- **THEN** memory SHALL default to `"4g"`, cpus to `"2"`, pids_limit to `256`
