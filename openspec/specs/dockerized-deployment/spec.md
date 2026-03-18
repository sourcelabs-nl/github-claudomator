# Dockerized Deployment

## Purpose

Define how the Claudomator application is packaged, configured, and deployed as a Docker container with persistent state, credential management, and configurable runtime environment.

## Requirements

### Requirement: Docker image packages full Claudomator runtime

The project SHALL include a `Dockerfile` that builds an image containing Node.js, git, jq, gh CLI, Claude Code CLI, the dashboard application (with dependencies installed), and all pipeline scripts. The image SHALL use `entrypoint.sh` as its entrypoint.

#### Scenario: Image builds successfully
- **WHEN** `docker build -t claudomator .` is run from the project root
- **THEN** the resulting image SHALL contain all required CLIs (`node`, `git`, `jq`, `gh`, `claude`) on PATH
- **AND** the dashboard dependencies SHALL be pre-installed (`node_modules/`)

#### Scenario: Image is distinct from isolation image
- **WHEN** both `Dockerfile` and `Dockerfile.claude` exist
- **THEN** `Dockerfile` SHALL build the full Claudomator runtime
- **AND** `Dockerfile.claude` SHALL remain unchanged for `isolation.mode: docker`

### Requirement: Docker Compose orchestrates deployment

The project SHALL include a `docker-compose.yml` that defines the Claudomator service with volume mounts for persistent state and env file for credentials.

#### Scenario: Compose mounts persistent state
- **WHEN** `docker compose up` is run
- **THEN** `config.yaml` SHALL be mounted read-only at `/app/config.yaml`
- **AND** `data/` SHALL be mounted read-write at `/app/data`
- **AND** `work/` SHALL be mounted read-write at `/app/work`

#### Scenario: Compose exposes dashboard port
- **WHEN** the container starts
- **THEN** port 3000 SHALL be mapped from container to host

#### Scenario: Compose reads credentials from env file
- **WHEN** `.env.docker` exists
- **THEN** `docker compose up` SHALL load environment variables from it

### Requirement: Setup script extracts and validates credentials

The project SHALL include a `docker-setup.sh` script that extracts credentials from the host, validates all prerequisites, and writes `.env.docker`. The script SHALL fail fast with clear error messages when prerequisites are missing.

#### Scenario: GitHub token extracted
- **WHEN** `gh auth token` succeeds
- **THEN** the script SHALL write `GH_TOKEN=<token>` to `.env.docker`

#### Scenario: GitHub CLI not authenticated
- **WHEN** `gh auth token` fails
- **THEN** the script SHALL print an error message directing the user to run `gh auth login`
- **AND** SHALL exit with a non-zero status

#### Scenario: Claude API key from environment
- **WHEN** `ANTHROPIC_API_KEY` is set in the host environment
- **THEN** the script SHALL write `ANTHROPIC_API_KEY=<key>` to `.env.docker`

#### Scenario: Claude OAuth from Keychain
- **WHEN** `ANTHROPIC_API_KEY` is not set and macOS Keychain contains Claude Code credentials
- **THEN** the script SHALL extract the OAuth credentials and write `CLAUDE_CREDENTIALS=<json>` to `.env.docker`

#### Scenario: Claude OAuth from credentials file
- **WHEN** `ANTHROPIC_API_KEY` is not set and `~/.claude/.credentials.json` exists
- **THEN** the script SHALL read the file and write `CLAUDE_CREDENTIALS=<json>` to `.env.docker`

#### Scenario: No Claude credentials found
- **WHEN** neither `ANTHROPIC_API_KEY` nor OAuth credentials are available
- **THEN** the script SHALL print an error message explaining how to authenticate
- **AND** SHALL exit with a non-zero status

#### Scenario: Git identity extracted from host
- **WHEN** `git config user.name` and `git config user.email` are configured on the host
- **THEN** the script SHALL write `GIT_USER_NAME` and `GIT_USER_EMAIL` to `.env.docker`

#### Scenario: Git identity not configured
- **WHEN** `git config user.name` or `git config user.email` is not set
- **THEN** the script SHALL print a warning (not an error) suggesting the user configure git
- **AND** SHALL continue without writing git identity vars

#### Scenario: .env.docker is gitignored
- **WHEN** `.env.docker` is written
- **THEN** it SHALL be listed in `.gitignore` to prevent credential leakage

### Requirement: Entrypoint configures runtime environment

The container SHALL use `entrypoint.sh` to configure git identity, GitHub authentication, and isolation mode before starting the dashboard.

#### Scenario: Git identity from config.yaml override
- **WHEN** `config.yaml` contains a `git.user_name` and/or `git.user_email` field
- **THEN** the entrypoint SHALL use those values for `git config --global`

#### Scenario: Git identity from env vars (default)
- **WHEN** `config.yaml` does not contain `git.user_name`/`git.user_email`
- **AND** `GIT_USER_NAME` and `GIT_USER_EMAIL` env vars are set
- **THEN** the entrypoint SHALL use the env var values for `git config --global`

#### Scenario: GitHub auth configured from token
- **WHEN** `GH_TOKEN` env var is set
- **THEN** the entrypoint SHALL run `gh auth setup-git` to configure git credential helper

#### Scenario: Claude OAuth credentials mounted
- **WHEN** `CLAUDE_CREDENTIALS` env var is set
- **THEN** the entrypoint SHALL write the value to `/root/.claude/.credentials.json`

#### Scenario: Isolation mode set to none
- **WHEN** the container starts
- **THEN** the entrypoint SHALL export `ISOLATION_MODE=none`

#### Scenario: Dashboard started
- **WHEN** all configuration is complete
- **THEN** the entrypoint SHALL start the dashboard in the foreground (not backgrounded)

### Requirement: Config supports optional git identity override

The `config.yaml` schema SHALL support an optional `git` section for overriding the default git identity used by the pipeline.

#### Scenario: Git section present in config
- **WHEN** `config.yaml` contains:
  ```yaml
  git:
    user_name: "Claudomator"
    user_email: "bot@example.com"
  ```
- **THEN** the entrypoint SHALL use these values instead of env vars

#### Scenario: Git section absent
- **WHEN** `config.yaml` does not contain a `git` section
- **THEN** the entrypoint SHALL fall back to `GIT_USER_NAME`/`GIT_USER_EMAIL` env vars

### Requirement: Configurable data directory

The `config.yaml` schema SHALL support a `data_dir` field that controls where `automation.db` and `dashboard.log` are written. The default value SHALL be `"."` (project root) for backward compatibility. All code that references the database or log file path SHALL resolve it relative to `data_dir`. The `.dashboard.pid` file SHALL remain at the project root (not affected by `data_dir`).

#### Scenario: Default data_dir (backward compatible)
- **WHEN** `config.yaml` does not contain a `data_dir` field
- **THEN** `automation.db` SHALL be written to the project root
- **AND** `dashboard.log` SHALL be written to the project root

#### Scenario: Custom data_dir
- **WHEN** `config.yaml` contains `data_dir: "data"`
- **THEN** `automation.db` SHALL be written to `data/automation.db`
- **AND** `dashboard.log` SHALL be written to `data/dashboard.log`

#### Scenario: Data directory auto-created
- **WHEN** `data_dir` is set to a path that does not exist
- **THEN** the directory SHALL be created automatically on startup

#### Scenario: PID file unaffected
- **WHEN** `data_dir` is set to any value
- **THEN** `.dashboard.pid` SHALL remain at the project root

### Requirement: README documents Docker deployment as primary option

The README Setup section SHALL present Docker deployment as "Option A (recommended)" and bare-metal as "Option B", with Docker listed first.

#### Scenario: Docker setup documented
- **WHEN** a user reads the Setup section
- **THEN** they SHALL see Docker setup first with three steps: configure `config.yaml`, run `docker-setup.sh`, run `docker compose up -d`

#### Scenario: Bare metal setup preserved
- **WHEN** a user reads the Setup section
- **THEN** the existing bare-metal setup instructions SHALL remain available under "Option B"
