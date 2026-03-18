## Why

Each pipeline step (plan, implement, verify, archive) currently spawns a fresh Docker container with `docker run --rm`, paying container startup cost every time and losing in-container state (installed dependencies, warm caches beyond volume-mounted dirs). Since worktree-based steps all operate on the same worktree for a given ticket, we can keep a single container alive across those steps and use `docker exec` for subsequent invocations, reducing overhead and preserving in-container state.

## What Changes

- Docker containers are created once per ticket (on the first worktree step) and reused for all subsequent steps until the ticket is dismissed, restarted, or archived
- The first worktree step creates a named, long-lived container (`sleep infinity`) instead of an ephemeral `--rm` container
- Subsequent steps use `docker exec` into the existing container instead of `docker run`
- Assessment continues to use ephemeral containers (it runs before any worktree exists)
- Container cleanup is added to dismiss/restart/archive flows
- Orphaned container cleanup is added to dashboard startup recovery

## Capabilities

### New Capabilities

- `docker-container-reuse`: Persistent Docker container lifecycle management — create once per ticket, exec into for subsequent steps, clean up on ticket completion

### Modified Capabilities

- `isolation-modes`: Docker execution scenario changes from ephemeral `docker run --rm` per step to a persistent container with `docker exec`. Credential handling changes from temp file per invocation to stable file per worktree. Container cleanup added to lifecycle.

## Impact

- `scripts/docker-exec.sh` — rewritten to support create-or-exec pattern
- `scripts/resolve-credentials.sh` — stable credentials file path for persistent containers
- `scripts/common.sh` — new container name derivation and removal helpers
- `scripts/claude-stream.sh` — cleanup trap adjustment (don't kill container, only the exec process)
- `scripts/plan-ticket.sh`, `implement-ticket.sh`, `instruct-ticket.sh`, `feedback-ticket.sh` — export container name
- `scripts/restart-ticket.sh` — container cleanup on dismiss/restart
- `dashboard/src/lib/recovery.ts` — orphaned container cleanup on startup
- `README.md` — updated Docker documentation
