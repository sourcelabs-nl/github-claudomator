## Context

Claudomator currently requires manual installation of Node.js, gh CLI, jq, and Claude Code CLI, plus isolation configuration (Seatbelt/Docker). A containerized deployment option packages everything into a single Docker image, reducing setup to credential extraction + `docker compose up`.

The existing `Dockerfile.claude` serves a different purpose — it's the image for `isolation.mode: docker` where only Claude Code runs inside a container. This new `Dockerfile` packages the entire Claudomator runtime.

## Goals / Non-Goals

**Goals:**
- One-command setup after credential extraction
- Zero host dependencies beyond Docker and gh CLI
- Persistent state (db, config, work) across container restarts
- Default git identity from host, overridable in config
- Container boundary provides isolation — no sandbox/seatbelt needed

**Non-Goals:**
- Replacing bare-metal deployment (both options coexist)
- Running `isolation.mode: docker` inside the container (Docker-in-Docker)
- Kubernetes or orchestration support
- Multi-user / multi-instance deployment

## Decisions

### Decision 1: Separate Dockerfile for full runtime

Use `Dockerfile` (the default) for the full Claudomator image, keeping `Dockerfile.claude` for the isolation-mode Claude-only image. The full image extends the Claude image concept but adds the dashboard, gh CLI, and project files.

**Why**: Clear separation of concerns. `Dockerfile.claude` = "run Claude in a box", `Dockerfile` = "run everything in a box".

### Decision 2: `docker-setup.sh` extracts credentials, fails fast

The setup script validates all prerequisites exist on the host, extracts credentials, and writes `.env.docker`. It does NOT prompt for missing values — it prints clear error messages and exits.

Credential priority:
- **Claude auth**: `ANTHROPIC_API_KEY` env var, then OAuth from Keychain/credentials file
- **GitHub auth**: `gh auth token` (requires gh CLI on host)
- **Git identity**: `git config user.name/email` from host

**Why fail-fast over interactive**: Keeps the script scriptable and CI-friendly. Missing prerequisites have clear fixes (`gh auth login`, set `ANTHROPIC_API_KEY`, etc.).

### Decision 3: `entrypoint.sh` configures runtime from env vars

The container entrypoint reads env vars from `.env.docker`, sets up git config and gh authentication, then starts the dashboard. Git identity can be overridden via `config.yaml` `git:` section.

Priority chain for git identity:
1. `config.yaml` `git.user_name` / `git.user_email` (if set)
2. `GIT_USER_NAME` / `GIT_USER_EMAIL` env vars (from setup script)

**Why entrypoint over build-time**: Credentials and identity should never be baked into the image. The entrypoint configures at runtime from mounted env vars.

### Decision 4: Configurable `data_dir` for runtime state

A new `data_dir` field in `config.yaml` controls where `automation.db` and `dashboard.log` are written. Default is `"."` (project root) for full backward compatibility. Docker sets it to `"data"`.

`db.ts` and `start.sh` resolve paths relative to `data_dir`. The directory is created automatically if it doesn't exist. `.dashboard.pid` stays at project root — it's ephemeral and process-local, not meaningful to persist or mount.

`drizzle.config.ts` is dev-only (used by `drizzle-kit generate`) — it stays hardcoded to the default path since migrations are generated against the local dev db.

**Why configurable over hardcoded**: Backward compatible for bare-metal users (default `"."`), clean for Docker (`"data"`), and flexible for custom deployments.

### Decision 5: Volume mounts for all persistent state

Three host paths mounted into the container:
- `./config.yaml:/app/config.yaml:ro` — user configuration (read-only)
- `./data:/app/data` — database + logs (read-write)
- `./work:/app/work` — git clones and worktrees (read-write)

**Why `work/` outside**: Worktrees persist across container restarts, avoiding ticket recovery issues. Clones don't need to be re-fetched after rebuilds.

### Decision 6: `isolation: none` as default for containerized deployment

When running inside Docker, the container boundary provides isolation. `isolation: none` avoids the sandbox warning banner and skip unnecessary Seatbelt checks. The setup script sets `ISOLATION_MODE=none` in `.env.docker`.

## Risks / Trade-offs

**File ownership (uid mapping)** → The container runs as root. Files created in `work/` will be owned by root on the host. This is acceptable for a developer tool but could be addressed later with `--user` flag if needed.

**Token expiry** → `GH_TOKEN` and OAuth tokens can expire. Re-running `docker-setup.sh` refreshes `.env.docker`. A container restart picks up the new values. No hot-reload of credentials while running.

**Port conflict** → Dashboard on port 3000 could conflict with other services. Configurable via `docker-compose.yml` port mapping or `dashboard.port` in config.
