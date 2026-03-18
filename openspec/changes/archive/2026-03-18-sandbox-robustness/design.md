## Context

The pipeline runs Claude Code headless with `--dangerously-skip-permissions`, which auto-approves all tool calls. Currently, Seatbelt sandboxing (macOS) is the only isolation mechanism, configured via `settings.json`. However, the setup is fragile: the script check can't verify actual OS enforcement, PATH resolution is a prompt-level hack, and worktree config propagation adds complexity. Project-level sandbox settings only affect interactive sessions, not headless pipeline runs — a scoping subtlety that was recently discovered.

Key files: `scripts/claude-stream.sh` (sandbox check + PATH hack + hints), `scripts/common.sh` (`ensure_worktree_sandbox_network()`), `dashboard/src/lib/config.ts` (config parsing), `dashboard/src/app/api/config/route.ts` (health endpoint), `dashboard/src/app/page.tsx` (GitHub health banner pattern).

## Goals / Non-Goals

**Goals:**
- Make isolation configurable: sandbox, Docker, or none (explicit opt-out)
- Remove fragile worktree sandbox propagation — sandbox config comes from global settings
- Make `claude-stream.sh` sandbox hints and PATH hack conditional on actual sandbox mode
- Add Docker as a first-class execution mode for `claude -p` invocations
- Warn users in the dashboard when no isolation is configured
- Keep the pipeline working identically for users who don't change their config (backwards compatible defaults)

**Non-Goals:**
- Verifying Seatbelt is actually enforcing at the OS level (not possible from userspace)
- Container orchestration (Kubernetes, docker-compose) — single `docker run` per invocation
- Sandbox configuration UI in the dashboard — config.yaml is the source of truth
- Changing how the outer interactive Claude session is sandboxed

## Decisions

### 1. Config-driven isolation mode via `config.yaml`

Add an `isolation` section to `config.yaml`:

```yaml
isolation:
  mode: "sandbox"  # "sandbox" | "docker" | "none"
  docker:
    image: "automation-claude:latest"
    cache_mounts:
      - "~/.m2:/root/.m2"
      - "~/.npm:/root/.npm"
```

**Why config.yaml and not settings.json?** The isolation mode is a pipeline concern, not a Claude Code concern. `settings.json` controls Claude's behavior; `config.yaml` controls the pipeline's behavior. Docker execution is a pipeline wrapper around Claude, not a Claude setting.

**Default:** `sandbox` for backwards compatibility. Users who haven't configured this section get the existing behavior.

**Alternative considered:** Auto-detect sandbox from `settings.json` — rejected because it conflates two concerns and makes Docker opt-in harder to configure.

### 2. Conditional sandbox code in `claude-stream.sh`

Read the isolation mode from config (or detect from environment). Three paths:

- **`sandbox` mode**: Keep the sandbox check (as a warning, not a hard block), PATH resolution, and sandbox hint in prompts. Remove the hard exit — downgrade to a logged warning since we can't verify enforcement anyway.
- **`docker` mode**: Skip sandbox check and PATH hack. Wrap the `claude -p` invocation in `docker run` with the worktree bind-mounted and caches volume-mounted. No prompt hints needed — tools are on PATH inside the container.
- **`none` mode**: Skip everything. No checks, no hints, no PATH hack. Just run `claude -p` directly.

**Why not keep the hard block?** The check gives false confidence (can't verify OS enforcement) and blocks users who intentionally want to run without sandbox. A warning in the dashboard is more useful than a script exit.

### 3. Docker execution via `docker run` in `claude-stream.sh`

When `mode: docker`, `claude-stream.sh` wraps the claude invocation:

```bash
docker run --rm \
  -v "$PWD:/workspace" \
  -w /workspace \
  -v "$HOME/.m2:/root/.m2" \
  -v "$HOME/.npm:/root/.npm" \
  -e ANTHROPIC_API_KEY \
  "$DOCKER_IMAGE" \
  claude -p "$PROMPT" --output-format stream-json --verbose --dangerously-skip-permissions
```

Key design choices:
- **Bind-mount the worktree** as the working directory. Claude writes directly to the host filesystem via the mount — no copy-in/copy-out needed.
- **Volume-mount caches** so dependencies aren't re-downloaded every run. Configurable via `cache_mounts` in config.
- **Pass `ANTHROPIC_API_KEY`** via `-e` flag. The key must be set on the host.
- **Streaming works natively**: Docker's stdout/stderr passthrough means the FIFO-based streaming in `claude-stream.sh` works unchanged — just prefix the command with `docker run`.
- **No sandbox needed inside the container**: Docker IS the sandbox. The container has no access to the host filesystem beyond the mounted volumes.

**Alternative considered:** Run the entire pipeline script in Docker — rejected because the scripts need access to git worktrees, `gh` CLI authentication, and the SQLite database, all on the host.

### 4. Dashboard isolation health check

Extend `/api/config` to return isolation status. The check reads `config.yaml`'s `isolation.mode`:

- `sandbox`: Check `~/.claude/settings.json` for `sandbox.enabled = true`. Return warning if not found.
- `docker`: Check if Docker is available (`docker info`). Return warning if Docker daemon isn't running.
- `none`: Return warning that no isolation is configured.

Display as a persistent amber banner (same pattern as `githubHealth` banner), dismissible per session.

### 5. Remove `ensure_worktree_sandbox_network()`

This function copies sandbox config from the automation project's `settings.local.json` into each worktree's `.claude/settings.json`. This is unnecessary because:
- Global `~/.claude/settings.json` already applies to all Claude invocations
- In Docker mode, sandbox isn't needed at all
- The function was solving a problem caused by project-level settings not applying to headless runs

Remove the function and all 4 call sites.

### 6. Dockerfile for Claude execution image

Provide a `Dockerfile.claude` in the project root:

```dockerfile
FROM node:20-slim
RUN npm install -g @anthropic-ai/claude-code
# Add common build tools
RUN apt-get update && apt-get install -y git openjdk-17-jdk maven && rm -rf /var/lib/apt/lists/*
```

Users build it once: `docker build -f Dockerfile.claude -t automation-claude:latest .`

The image contains Claude Code CLI + common build tools (node, java, maven). Users can extend it for their stack.

## Risks / Trade-offs

- **Docker startup latency** (~2-5s per invocation) → Acceptable given Claude runs are minutes long. Mitigation: keep container lightweight.
- **Docker image maintenance** → Users must rebuild when Claude Code CLI updates. Mitigation: document this clearly.
- **API key in container** → Passed via `-e` flag, visible in `docker inspect`. Mitigation: standard Docker practice; secrets management is out of scope.
- **`none` mode is genuinely unsafe** → Documented clearly. Dashboard banner provides constant visibility.
- **Backwards compatibility** → Default mode is `sandbox`, so existing setups keep working without config changes.
