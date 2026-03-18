## Context

The pipeline runs Claude Code in Docker containers for isolation. Each pipeline step (plan, implement, verify, archive) spawns a fresh `docker run --rm` container via `docker-exec.sh`. Worktree-based steps all operate on the same worktree directory, mounted into the container at `/workspace`. Credentials are resolved per invocation from macOS Keychain or `~/.claude/.credentials.json` and mounted as a temp file.

The current ephemeral approach means every step pays container startup cost and loses in-container state (e.g., npm packages installed during implementation are gone for verification). Volume-mounted caches (`~/.m2`, `~/.npm`) partially mitigate this but don't cover everything.

## Goals / Non-Goals

**Goals:**
- Reuse a single Docker container across all worktree-based steps for a given ticket
- Preserve in-container state (installed dependencies, tool caches) between steps
- Clean up containers reliably on dismiss, restart, and archive
- Handle orphaned containers on dashboard restart

**Non-Goals:**
- Container reuse for assessment (runs in a different directory, before any worktree exists)
- Remote Docker host execution (separate future initiative)
- Changing the Docker image or Dockerfile

## Decisions

### Decision 1: `sleep infinity` + `docker exec` pattern

Create a long-lived container with `sleep infinity` as the entrypoint. Execute Claude commands via `docker exec`.

**Why over start/stop**: Starting and stopping containers between steps would lose in-container state (the primary benefit of reuse). `sleep infinity` keeps the container warm with minimal resource usage. `docker exec` returns the exit code of the executed command, so error handling works identically to `docker run`.

**Why over `docker run` without `--rm`**: A stopped container can't be exec'd into. We'd need `docker start` + `docker exec`, adding complexity. `sleep infinity` is the standard pattern for long-lived utility containers.

### Decision 2: Predictable container naming via `CHANGE_NAME`

Container name: `automation-<CHANGE_NAME>` (e.g., `automation-issue-42-add-user-auth`). Derived from the same `derive_names()` function in `common.sh` that already produces the worktree path and branch name.

**Why**: Deterministic naming means any script can derive the container name from ticket inputs without a registry. Makes orphan detection trivial (`docker ps --filter "name=automation-"`).

### Decision 3: Opt-in via `DOCKER_CONTAINER_NAME` env var

`docker-exec.sh` checks if `DOCKER_CONTAINER_NAME` is set. If not, it falls back to the current `docker run --rm` behavior. This keeps assessment (and any future ephemeral use cases) working without changes.

**Why**: Minimal blast radius. The new code path only activates when scripts explicitly opt in by exporting the container name.

### Decision 4: Stable credentials file per worktree

For persistent containers, store the credentials file at `$WORKTREE_DIR/.docker-creds.json` (gitignored) instead of a random `mktemp` path. Re-extract credentials before each `docker exec` to handle token refresh. The bind-mount path stays stable across the container's lifetime.

**Why over mounting host credentials directly**: The host path differs between macOS Keychain extraction (no file) and Linux (`~/.claude/.credentials.json`). A stable intermediate file normalizes both cases and allows refresh without container restart.

## Risks / Trade-offs

**Container accumulation if cleanup fails** → Orphaned container cleanup on dashboard startup scans for `automation-*` containers not matching active tickets. Additionally, `restart-ticket.sh` explicitly removes the container.

**Stale credentials in long-lived containers** → Credentials are re-extracted to the stable file before each `docker exec`. Since the file is bind-mounted, the container sees updated content immediately.

**Container survives ticket interruption** → When a ticket is interrupted (SIGTERM to the bash script), `docker exec` is killed but the container stays alive. This is intentional — the next step can reuse it. Cleanup happens on dismiss/restart/archive.

**Docker daemon restart kills containers** → `docker-exec.sh` checks if the named container is running. If it exists but is stopped, it removes and recreates it. No manual recovery needed.
