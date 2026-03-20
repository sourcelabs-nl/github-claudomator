# GitHub Claudomator

*From issue to PR while you sip coffee*

Automated pipeline that picks up GitHub issues from a Project board, assesses and plans them using Claude Code, and implements them as PRs — all controlled via a real-time dashboard.

## How It Works

1. **Scan** — Fetches issues from the "Ready" column of a GitHub Project board, updates existing tickets with latest data, auto-detects whether the target repo supports OpenSpec, and automatically triggers assessment for new tickets
2. **Assess** — Claude Code auto-clones the target repo if needed, then evaluates the ticket with full codebase access. It produces an assessment summary with a complexity classification ("simple" or "complex"), or posts clarification questions as GitHub comments if details are missing

From here, the pipeline follows one of two flows based on ticket complexity and repo capability:

**Direct Flow** (simple tickets, or repos without OpenSpec):

3. **Implement** — You click Implement with optional instructions, then Claude Code implements the change directly based on the assessment summary, runs tests and linters, and creates a PR

**OpenSpec Flow** (complex tickets in repos with OpenSpec):

3. **Plan** — Claude Code creates OpenSpec artifacts (proposal, design, specs, tasks) in a git worktree and opens a draft PR for review
4. **Review** — You review the plan on the dashboard, then approve
5. **Implement** — You approve with optional instructions, then Claude Code implements the tasks from the plan in the worktree, runs tests and linters, and marks the PR as ready for review
6. **Verify & Archive** — Post-implementation verification with up to `max_verify_attempts` fix attempts (configurable), then archives the OpenSpec change

If implementation produces no changes (Claude blocked or failed silently), it automatically retries (the "Ralph loop", configurable via `max_impl_attempts` in config.yaml).

The dashboard auto-detects which flow to recommend: repos with an `openspec/` directory get the full OpenSpec flow for complex tickets, while repos without it default to Direct flow. For complex tickets in non-OpenSpec repos, the user can opt in to provisioning OpenSpec skills into the worktree.

Each ticket gets its own git worktree for isolation. The dashboard shows real-time streaming logs (with terminal-style headers in the ticket list), ticket states, assessment/plan/implementation summaries rendered as markdown, and provides action controls at every stage. Tickets can be maximized to full-screen from the list view, and filtered by status via a popover.

### Ticket States

```
queued → assessing → assessed → planning → planned → approved → implementing → implemented → archived
```

At any point a ticket can move to `needs_clarification` (with questions posted as GitHub comments), `blocked` (with error details), or `dismissed`. Blocked tickets can be retried — the retry action automatically detects which stage to resume (assess, plan, or implement). Dismissed tickets are cleaned up (worktree and branch removed) and hidden from the active workflow.

### Dashboard Actions

| Action | Description |
|---|---|
| **Refresh** (icon button) | Scan the project board for new "Ready" issues and auto-assess them |
| **Plan** | Begin planning an assessed ticket (OpenSpec flow) |
| **Implement** | Trigger direct implementation or approve a plan |
| **Instruct** | Give Claude instructions and re-run the current pipeline phase |
| **Answer Questions** | Respond to clarification questions before re-assessment |
| **Retry** | Retry the last failed stage (auto-detected) |
| **Restart** | Full reset — closes PR, deletes branch, clears state, and re-queues for assessment |
| **Interrupt** | Kill a running pipeline process |
| **Refresh from GitHub** | Pull latest issue title and description from GitHub |
| **Dismiss** | Clean up worktree and mark ticket as dismissed |
| **Archive** | Clean up worktree and mark a completed ticket as archived |
| **Maximize** (icon button) | Expand a ticket card to full-screen with auto-opened log panel |
| **Filter** (popover) | Show/hide tickets by status; persisted to localStorage; dismissed/archived hidden by default |

## Architecture: Headless Claude Code with Isolation

The pipeline runs Claude Code in **headless mode** — no interactive terminal, no permission prompts. This is how each stage works under the hood:

### Execution flow

```
Dashboard (Next.js)
  → API route (e.g. /api/start)
    → runner.ts spawns bash script (e.g. assess-ticket.sh)
      → script calls claude-stream.sh with a prompt
        → claude -p "<prompt>" --output-format stream-json --verbose --dangerously-skip-permissions
          → Claude Code runs autonomously (with configured isolation)
        → streams progress to stderr (visible in dashboard logs)
        → returns final JSON result to stdout
      → script parses result and outputs JSON
    → API route updates ticket state via Drizzle ORM
  → Dashboard polls /api/tickets every 5s for updates
```

### `--dangerously-skip-permissions`

This flag is **required** for headless (non-interactive) Claude Code. Without it, `claude -p` would hang waiting for the user to approve tool calls (file reads, bash commands, etc.). With this flag, all tool calls are auto-approved.

Without isolation, `--dangerously-skip-permissions` gives Claude unrestricted access. Configure an isolation mode in `config.yaml` to limit what Claude can do:

```yaml
isolation:
  mode: "docker"  # "docker" | "sandbox" | "none"
```

The dashboard displays a warning banner when no effective isolation is detected. See [Configure isolation](#4-configure-isolation) for setup details.

### Isolation modes

There are two ways to get Docker-based isolation, and two non-Docker options:

#### Docker Compose (simplest)

Run the entire Claudomator — dashboard and Claude CLI — inside a single container via `docker compose up -d`. The container boundary provides isolation: Claude runs with `isolation: none` internally, but filesystem and network access are restricted by the container. No sandbox configuration, no separate image build, no isolation mode to configure. The dashboard auto-detects that it's running inside Docker and suppresses the "no isolation" warning.

See [Option A: Docker](#option-a-docker-recommended) in Setup for the three-step quickstart.

#### Docker isolation mode (bare metal + containers)

For bare-metal deployments where you want the dashboard running on the host but Claude sandboxed in containers. Each Claude invocation is wrapped in `docker run` using a purpose-built image (`Dockerfile.claude`), with the worktree bind-mounted and credentials passed through automatically.

Key properties:

- **Container reuse** — the first worktree step (planning) creates a persistent named container, and subsequent steps (implementation, verification, archive) exec into it. This preserves in-container state (installed dependencies, tool caches) between steps
- **No sandbox configuration needed** — tools (Node.js, Java, Maven) are pre-installed on PATH inside the container. No Seatbelt profiles, no PATH hacks, no global settings required
- **Non-root execution** — the container runs as a non-root `claude` user (required because the Claude CLI refuses `--dangerously-skip-permissions` as root)
- **Cache mounts** — host caches (`~/.m2`, `~/.npm`) can be volume-mounted to avoid re-downloading dependencies on each run
- **Automatic cleanup** — containers are cleaned up on dismiss, restart, archive, and interrupt. Orphaned containers are removed on dashboard startup

The isolation image is built automatically on first `./start.sh`. To build or rebuild manually: `./docker.sh build`

```yaml
isolation:
  mode: "docker"
  docker:
    image: "automation-claude:latest"
    cache_mounts:
      - "~/.m2:/home/claude/.m2"
      - "~/.npm:/home/claude/.npm"
```

If `ANTHROPIC_API_KEY` is set, it's forwarded as an env var. Otherwise, OAuth credentials (Claude Max subscription) are extracted from the macOS Keychain or `~/.claude/.credentials.json` and mounted into the container.

##### Container hardening

Docker containers are hardened by default with security flags and resource limits. All settings are configurable via `config.yaml` under `isolation.docker.security` and `isolation.docker.resources`:

| Control | Default | Docker flag | Purpose |
|---|---|---|---|
| `cap_drop_all` | `true` | `--cap-drop=ALL` | Remove all Linux capabilities |
| `no_new_privileges` | `true` | `--security-opt=no-new-privileges` | Prevent privilege escalation via setuid |
| `read_only` | `true` | `--read-only` | Read-only root filesystem (writable tmpfs for `/tmp` and `/home/claude`) |
| `memory` | `"4g"` | `--memory=4g` | Max memory per container |
| `cpus` | `"2"` | `--cpus=2` | Max CPU cores per container |
| `pids_limit` | `256` | `--pids-limit=256` | Max processes per container (prevents fork bombs) |

To disable a security flag (e.g., if a build tool needs a writable root filesystem):

```yaml
isolation:
  docker:
    security:
      read_only: false
```

##### Network proxy (Docker Compose only)

When running via `docker compose`, a Squid forward proxy restricts outbound network access from all containers. Only domains listed in `docker/allowlist.txt` are reachable.

Default allowed domains include npm registry, Maven Central, Spring repos, GitHub, and Anthropic APIs. To allow additional domains:

1. Edit `docker/allowlist.txt` (one domain per line, prefix with `.` for subdomains)
2. Restart the proxy: `docker compose restart squid`

Claude containers do not need to restart. The proxy is not available in bare-metal mode (only in Docker Compose deployments).

##### Docker socket proxy (filtered Docker API access)

If your target repos need Docker access (Testcontainers for integration tests, docker compose for local dependencies, etc.), Claude containers need Docker API access. Mounting the raw Docker socket would give the agent unrestricted host control, so a filtered [docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy) sits between Claude containers and the Docker daemon.

The proxy allows only safe API endpoints (containers, images, networks, volumes) and denies dangerous operations (exec, privileged containers, swarm, secrets). This is opt-in and disabled by default.

**Enable it:**

```yaml
isolation:
  mode: "docker"
  docker:
    socket_proxy:
      enabled: true
```

**Docker Compose mode:** The proxy runs as a sidecar service alongside Squid. Rebuild and restart:

```bash
docker compose build claudomator
docker compose up -d
```

**Bare-metal mode:** `./start.sh` automatically starts the proxy when `socket_proxy.enabled: true`. `./stop.sh` stops it. You can also manage it manually:

```bash
./scripts/socket-proxy-start.sh   # create network + start proxy
./scripts/socket-proxy-stop.sh    # stop proxy + remove network
```

Claude containers connect via `DOCKER_HOST=tcp://socket-proxy:2375` over a shared Docker network. They never have direct access to the Docker socket.

#### Sandbox (OS-level isolation)

Sandboxing provides OS-level filesystem and network restrictions using **Seatbelt** (macOS) or **bubblewrap** (Linux). This mode requires more configuration than Docker — you need to set up global Claude settings, manage write paths for build tools, and handle PATH resolution for sandboxed shells. Note that project-level sandbox settings (`.claude/settings.json`) only affect the interactive Claude session, **not** headless `claude -p` invocations — you must use global settings (`~/.claude/settings.json`) for the pipeline. See [Sandbox reference](#sandbox-reference) below for full configuration details.

#### None (no isolation)

No isolation. Claude runs directly on the host with unrestricted access. The dashboard will show a persistent warning banner. Only use this if you trust the target repos and accept the risk.

### `claude-stream.sh` — Central wrapper

All pipeline scripts route through `claude-stream.sh`, which:

1. **Reads isolation mode** from `ISOLATION_MODE` env var (default: `sandbox`). In `sandbox` mode: checks for sandbox in settings, resolves tool paths, and prepends sandbox prohibition + PATH hints to the prompt. In `docker` mode: wraps the `claude -p` command in `docker run` with the worktree bind-mounted and caches volume-mounted. In `none` mode: runs `claude -p` directly without any sandbox-related logic
2. **Streams output** — runs `claude -p` with `--output-format stream-json`, pipes assistant messages to stderr (captured as dashboard logs), and captures the final result for stdout
3. **Logs timestamped run markers** — emits `--- [YYYY-MM-DD HH:MM:SS] Claude run started (isolation: <mode>) ---` and `--- [YYYY-MM-DD HH:MM:SS] Claude run finished ---` to stderr, providing clear timing visibility in the dashboard logs
4. **Manages the process** — uses a FIFO and traps SIGTERM/SIGINT for clean shutdown when the dashboard interrupts a ticket

### Process management

The dashboard tracks running Claude processes:

- Each spawned script runs in a **detached process group** so the entire tree (bash → claude → child processes) can be killed together
- The process PID is stored in SQLite so it survives dashboard restarts
- **Interrupt** sends SIGTERM to the process group, with SIGKILL escalation after 3 seconds
- On startup, `recovery.ts` detects orphaned processes (PID in DB but process dead) and recovers stuck tickets by parsing their last output

### Worktree isolation

Each ticket being planned/implemented gets its own **git worktree** branched from main. This means:

- Multiple tickets can be worked on in parallel without conflicts
- Each ticket's changes are isolated until merged
- Restarting a ticket closes the PR, deletes the remote branch, cleans up the worktree and local branch, clears all state, and re-queues for assessment

**Why manual worktrees instead of Claude Code's built-in `--worktree` isolation?**

Claude Code offers built-in worktree isolation (via the `--worktree` CLI flag or `isolation: "worktree"` on the Agent tool), which creates an ephemeral worktree per invocation and cleans it up when done. This works well for single-shot tasks but doesn't fit a multi-stage pipeline.

The pipeline runs Claude Code multiple times against the same worktree across stages: plan → implement → verify → archive. Each invocation needs to pick up where the previous one left off — the planned artifacts, committed code, and git branch must persist between stages. Claude Code's built-in isolation creates a *fresh* worktree each time, so cross-invocation state would be lost.

By managing worktrees manually (`git worktree add` in the scripts, paths in `work/worktrees/<name>`), the pipeline controls the full lifecycle: creation during planning, reuse during implementation and verification, and cleanup on dismiss/restart/archive.

### Repository freshness

The pipeline ensures every stage works with the latest data across two dimensions: the **codebase** (git) and the **issue data** (GitHub API).

**Codebase freshness** — each script updates the local repo before Claude touches it:

- **Assessment**: auto-clones the target repo if it doesn't exist yet, then runs `git fetch --prune`, checks out the default branch, and pulls latest changes before every assessment
- **Planning**: fetches from origin with prune, cleans up any stale worktree and branch from previous runs, then creates a fresh worktree from `origin/main` (or reuses an existing remote branch if re-planning). After entering the worktree, rebases onto `origin/main` via `sync_with_main` so the plan is always based on the latest code
- **Implementation**: if the worktree is missing or invalid (e.g. after a dashboard restart), it recreates it from the remote branch. Rebases onto `origin/main` via `sync_with_main` before starting work, and `git pull --rebase` before pushing to avoid conflicts with any upstream changes

**Issue data freshness** — each action re-fetches from GitHub before passing data to Claude:

- **Scan** refreshes title and description for already-tracked tickets, so changes made directly on GitHub are picked up
- **Start**, **reassess**, and **retry** all call `fetchIssue` to get the latest issue body and comments before passing them to the assessment or planning prompt — this means clarifications added as GitHub comments are included automatically
- **Refresh from GitHub** is a manual dashboard action that pulls the latest title and description on demand, useful after editing an issue body outside the pipeline

This means you can update an issue on GitHub (add details, answer questions, refine requirements) and the next pipeline action will automatically pick up those changes.

### SQLite state management (`automation.db`)

The pipeline uses a local SQLite database as its single source of state. It is auto-created on first dashboard start and requires no external database setup. It stores:

- **Ticket state** — current state (`queued`, `assessing`, `assessed`, `planning`, etc.), plus the assessment summary, plan summary, implementation summary, PR URL, questions, and user feedback for each ticket
- **Process tracking** — the PID of running Claude processes, so the dashboard can interrupt them and recover from crashes (see Process management above)
- **Streaming logs** — every line of stdout/stderr from pipeline scripts is stored per ticket, enabling the dashboard to show real-time logs and historical logs for archived tickets. JSON blocks in logs are automatically rendered as human-readable key-value text. Stage dividers and Claude run markers include timestamps for timing visibility
- **Notifications** — a feed of pipeline events (assessment complete, PR created, errors) shown in the dashboard notification bell

The database uses WAL mode for concurrent read/write access (the dashboard reads while scripts write logs). Schema is defined in `dashboard/src/lib/schema.ts` using Drizzle ORM, and migrations are managed by drizzle-kit. The baseline migration and any future migrations live in `dashboard/drizzle/`. Migrations are applied automatically on startup via Drizzle's `migrate()` function. All queries use Drizzle's type-safe query builder — types are inferred from the schema, not hand-written.

### Prompt engineering and quality controls

Each pipeline stage constructs a detailed prompt that drives Claude Code's behavior. The prompts are built dynamically in the shell scripts, combining issue data, codebase context, and strict instructions.

**Assessment prompt** (`assess-ticket.sh`): Claude runs *inside the cloned target repo* so it has full codebase access. The prompt instructs it to search the codebase to answer its own questions before flagging anything as unclear — e.g., if the issue mentions a database table, Claude should find and read the schema rather than asking about it. It evaluates against three criteria: clear acceptance criteria, bounded scope (single PR), and sufficient technical context. The output is structured JSON with a detailed summary referencing specific files and patterns found, concrete implementation steps, and explicit assumptions. If the issue references screenshots, they are downloaded (with GitHub authentication for private URLs) and passed to Claude as image files for multimodal analysis. Downloaded files are validated to be actual images — error pages or broken downloads are discarded.

**Planning prompt** (`plan-ticket.sh`): Includes a hard stop rule — if *anything* is unclear, Claude must stop immediately and return a `needs_clarification` JSON instead of guessing. The assessment summary from the previous stage is injected into the prompt so Claude builds on the prior analysis. If the ticket is clear, Claude runs the `/openspec-ff-change` skill which generates structured OpenSpec artifacts (proposal, design, specs, task breakdown) in the worktree. OpenSpec skills are automatically provisioned into the worktree before invocation.

**Implementation prompt** (`implement-ticket.sh`): For **direct (simple) implementations**, the prompt focuses on implementing the change without pre-implementation quality checks — the target repo's CLAUDE.md already describes project conventions. Post-implementation, Claude runs compile/test/lint checks only if application code was changed (not for config-only or docs-only changes). For **OpenSpec (complex) implementations**, the prompt instructs Claude to discover and respect project-specific code quality rules *before* writing any code — it must find lint configs (ESLint, ktlint, checkstyle, etc.), run existing checks, and note which tools are enforced. It runs all tests before and after implementation. User-provided instructions (optional, from the dashboard dialog) are prepended to the prompt in both flows.

In sandbox mode, the sandbox bypass prohibition is centrally enforced by `claude-stream.sh` which prepends it to every prompt. In docker and none modes, no sandbox hints are added.

**Implementation retry loop ("Ralph loop")**: If Claude's implementation run produces no file changes (no git diff, no new files), the system automatically retries up to `max_impl_attempts` times (default 3, configurable in config.yaml). This handles cases where Claude blocks, fails silently, or encounters transient API errors. Each attempt is logged with its attempt number. Verification retries are controlled by `max_verify_attempts` (default 2).

**Verification loop**: After implementation (OpenSpec flow only), Claude runs `/openspec-verify-change` to review its own work. If it finds issues (detected by checking `git diff`), fixes are committed and verification runs again — up to 2 attempts. The prompt instructs it to fix *all* issues including minor and cosmetic ones, not leave them as suggestions.

**What drives output quality**:

- **Codebase context** — Claude runs inside the actual repo, not in isolation. It can read files, search patterns, and understand conventions before making decisions
- **Assessment as input to planning** — the assessment summary (with file references, steps, and assumptions) is passed forward, so planning builds on verified understanding rather than re-reading the issue from scratch
- **Structured JSON contracts** — each stage outputs well-defined JSON, making it parseable and recoverable. If output is malformed, `parseLastJson` extracts the last valid JSON block. Assessment results are validated for a correct `status` field — API error JSON or other unexpected responses are caught and the ticket is marked as blocked instead of falsely assessed
- **Target repo CLAUDE.md** — the target repository's own `CLAUDE.md` (project instructions) is automatically picked up by Claude Code, providing project-specific conventions, architecture rules, and coding standards that guide all stages
- **OpenSpec skills** — `/openspec-ff-change`, `/openspec-apply-change`, `/openspec-verify-change`, and `/openspec-archive-change` are Claude Code skills that enforce a structured artifact workflow (proposal → design → specs → tasks → implementation → verification → archive). Skills are automatically provisioned from the automation repo into worktrees before use, so target repos don't need to have them committed
- **GitHub issue feedback loop** — the pipeline posts its findings back to GitHub issues as comments at every stage: clarification questions (as checklists), assessment summaries, plan-ready notifications with PR links, and implementation completion notices. This keeps the issue as the single source of truth and allows team members to follow progress without accessing the dashboard

### Sandbox reference

This section covers the details of sandbox mode (`isolation.mode: "sandbox"`). If you're using Docker isolation, you can skip this entirely.

#### Sandbox scope and limitations

**Sandbox settings are scoped to the Claude Code process that reads them.** This has important implications for the pipeline:

- **Project-level settings** (`.claude/settings.json`) only affect the **interactive** Claude Code session running in that project directory (i.e., you as the developer). They do **not** affect headless `claude -p` invocations in worktrees
- **Worktree-level settings** (`work/worktrees/<name>/.claude/settings.json`) affect the **headless** Claude Code process that runs inside that worktree. The pipeline provisions PostToolUse hooks into worktrees via `ensure_worktree_hooks()` for dashboard log streaming
- **Global settings** (`~/.claude/settings.json`) affect all Claude Code invocations, both interactive and headless

```
~/.claude/settings.json                  ← affects ALL Claude invocations
automation/.claude/settings.json         ← affects YOUR interactive session only
work/worktrees/<name>/.claude/settings.json  ← affects the HEADLESS pipeline Claude only
```

**Nested sandbox inheritance**: Seatbelt profiles are inherited by child processes and can only become **more** restrictive, never less. If the dashboard is started from within a sandboxed Claude session (`./start.sh` via Bash tool), all pipeline scripts inherit the outer sandbox restrictions. The inner Claude's sandbox settings cannot grant access that the outer sandbox blocks. To avoid this, **always start the dashboard from a terminal**, not from within Claude Code.

**The script check is advisory, not enforcing**: When `isolation.mode` is `sandbox`, `claude-stream.sh` checks `~/.claude/settings.json` for `sandbox.enabled = true` and logs a warning if not found. It cannot verify that Seatbelt is actually enforcing restrictions at the OS level. The dashboard health check provides the same warning in the UI.

#### Sandbox best practices for worktree pipelines

The sandbox restricts filesystem writes to a set of allowed paths. Since worktrees live under `work/worktrees/` inside the project directory, they are writable by default (the project directory is always allowed). However, build tools need access to additional paths:

- **`/tmp` and `/private/tmp`** — many build tools (Maven, npm, compilers) use temp directories for caches, intermediate output, and lock files. Without write access, builds will fail with permission errors
- **`~/.m2`** — Maven's local repository cache. Required for any JVM project so dependencies can be downloaded and cached
- **`~/.npm`** — npm's global cache. Required for frontend projects

Configure these in `~/.claude/settings.json` (global settings):

```json
{
  "sandbox": {
    "enabled": true,
    "permissions": {
      "fs": {
        "write": ["~/.m2", "~/.npm", "/tmp", "/private/tmp"]
      }
    },
    "network": {
      "allowedDomains": [
        "repo.maven.apache.org",
        "repo1.maven.org",
        "registry.npmjs.org",
        "*.npmjs.org"
      ]
    }
  }
}
```

**Why global settings?** Global settings (`~/.claude/settings.json`) apply to all Claude Code invocations, including headless runs in worktrees. Project-level settings only affect the interactive session (see [Sandbox scope and limitations](#sandbox-scope-and-limitations)).

**Diagnosing sandbox issues**: if a build tool fails with "Operation not permitted" or "Permission denied" for a path outside the allowed list, add that path to `sandbox.permissions.fs.write`. Common culprits include language-specific caches (`~/.gradle`, `~/.cargo`, `~/.cache`) and tool config directories.

**PATH resolution in sandboxed environments**: The sandbox shell doesn't source version managers (nvm, fnm, sdkman). `claude-stream.sh` compensates by resolving `node`, `mvn`, `java` paths on the host and injecting `export PATH=...` into the prompt. This is a workaround, not a guarantee — if Claude forgets to run the export, tools won't be found.

## Setup

### Option A: Docker (recommended)

The fastest way to get started. Requires only [Docker](https://www.docker.com/) and [GitHub CLI](https://cli.github.com/) on the host.

**1. Configure target repo**

```bash
cp config.yaml.template config.yaml
```

Edit `config.yaml` with your repo and project board details (see [Configuration reference](#configuration-reference) below).

**2. Extract credentials**

```bash
./docker.sh setup
```

This extracts your GitHub token, Claude credentials, and git identity from the host and writes them to `docker/.env.docker`. It fails fast with clear error messages if anything is missing.

Your `gh` token needs the `project` scope (write access) to move tickets on the project board. If you only have `read:project`, add it:

```bash
gh auth refresh -s project
```

**3. Start**

```bash
docker compose up -d
# Dashboard at http://localhost:3000
```

The container boundary provides isolation — Claude runs with `isolation: none` inside the container, which is safe because the container restricts filesystem and network access. No Seatbelt or sandbox configuration needed. The dashboard detects that it's running inside Docker and suppresses the "no isolation" warning.

**Data persistence:** `config.yaml`, `data/` (database + logs), `work/` (git clones + worktrees), and `~/.m2` (Maven cache) are mounted from the host and survive container restarts. To refresh credentials (e.g., expired tokens), re-run `docker-setup.sh` and restart the container.

**Conflict prevention:** A lock file (`data/.dashboard.lock`) prevents running the dashboard both locally and in Docker simultaneously. If one is already running, the other will refuse to start with a clear error message.

### Option B: Bare metal

For more control or when Docker isn't available.

**Prerequisites:**

- [Node.js](https://nodejs.org/) (v18+)
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) (`claude` command available)
- [GitHub CLI](https://cli.github.com/) (`gh` authenticated with repo and project **write** access)
- `jq` (for JSON parsing in scripts)
- [Docker](https://www.docker.com/) (only if using `isolation.mode: "docker"`)

**1. Install dependencies**

```bash
cd dashboard && npm install
```

**2. Configure target repo**

```bash
cp config.yaml.template config.yaml
```

Edit `config.yaml` with your repo and project board details (see [Configuration reference](#configuration-reference) below).

**3. Configure GitHub CLI token**

The `gh` CLI needs the `project` scope (write access) to move tickets on the project board. If your token only has `read:project`, the board moves will fail silently.

Add the `project` scope to your existing token:

```bash
gh auth refresh -s project
```

You can verify your scopes with:

```bash
gh auth status
```

Required scopes: `repo`, `project`, `read:org`.

**4. Configure isolation**

Claude Code runs with `--dangerously-skip-permissions` for headless operation. Configure an isolation mode in `config.yaml` to limit what Claude can do. See [Isolation modes](#isolation-modes) for details on each mode.

```yaml
isolation:
  mode: "docker"  # "docker" | "sandbox" | "none"
```

**Option A: Docker (recommended)** — Run Claude inside a container. The isolation image is built automatically on first `./start.sh` if it doesn't exist. Just configure:

```yaml
isolation:
  mode: "docker"
  docker:
    image: "automation-claude:latest"
    cache_mounts:
      - "~/.m2:/home/claude/.m2"
      - "~/.npm:/home/claude/.npm"
```

To build or rebuild the image manually: `./docker.sh build`

**Option B: Sandbox** — OS-level isolation via Seatbelt (macOS) or bubblewrap (Linux). Requires additional configuration in `~/.claude/settings.json` — see [Sandbox (OS-level isolation)](#sandbox-os-level-isolation) for setup and caveats.

```yaml
isolation:
  mode: "sandbox"
```

**Option C: None** — No isolation. Claude runs directly on the host with unrestricted access. The dashboard will show a persistent warning banner.

```yaml
isolation:
  mode: "none"
```

**5. Start the dashboard**

```bash
./start.sh
# Dashboard at http://localhost:3000
```

Stop with:

```bash
./stop.sh
```

### Configuration reference

```yaml
instance_id: "my-instance"

# data_dir: "data"          # where automation.db and dashboard.log are stored (default: ".")

targets:
  - repo: "owner/repo-name"
    project_name: "My Project"      # optional, falls back to repo name
    project_number: 4
    columns:
      ready: "Ready"
      in_progress: "In progress"

pipeline:
  max_concurrent_pipelines: 3
  max_impl_attempts: 3
  max_verify_attempts: 2

isolation:
  mode: "docker"             # "docker" | "sandbox" | "none"
  # docker:
  #   image: "automation-claude:latest"
  #   cache_mounts:
  #     - "~/.m2:/home/claude/.m2"
  #     - "~/.npm:/home/claude/.npm"
  #   security:
  #     cap_drop_all: true          # drop all Linux capabilities (default: true)
  #     no_new_privileges: true     # prevent privilege escalation (default: true)
  #     read_only: true             # read-only root filesystem (default: true)
  #   resources:
  #     memory: "4g"                # max memory per container (default: "4g")
  #     cpus: "2"                   # max CPU cores per container (default: "2")
  #     pids_limit: 256             # max processes per container (default: 256)
  #   socket_proxy:
  #     enabled: false              # filtered Docker API access for repos that need Docker (default: false)

# git:                       # optional: override git identity for commits
#   user_name: "Claudomator"
#   user_email: "bot@example.com"

dashboard:
  port: 3000
```

The legacy `target:` (singular) format is still supported for backwards compatibility.

## Project Structure

```
.dockerignore            # Excludes host node_modules, .next, data/, work/ from Docker builds
config.yaml.template     # Template for config.yaml — copy to config.yaml and customize
docker/                  # Docker build files (Dockerfile, Dockerfile.claude, entrypoint, setup script)
docker-compose.yml       # Compose file for containerized deployment
docker.sh                # Convenience wrapper for Docker operations (setup, build)
config.yaml              # Local config (gitignored) — target repos, pipeline, and dashboard config
start.sh / stop.sh       # Dashboard lifecycle scripts (bare metal)
automation.db            # SQLite database (auto-created, or in data/ if data_dir is set)
dashboard/               # Next.js dashboard — UI, API routes, and lib modules
  src/lib/schema.ts      #   Drizzle ORM schema (source of truth for DB structure)
  src/lib/db.ts          #   Database access layer (Drizzle query builder)
  drizzle.config.ts      #   drizzle-kit configuration
  drizzle/               #   Migration SQL files (managed by drizzle-kit)
scripts/                 # Pipeline shell scripts (assess, plan, implement, etc.)
  common.sh              #   Shared functions (worktree, hooks provisioning, OpenSpec provisioning)
openspec/                # OpenSpec artifacts and specs
work/                    # Cloned target repos and worktrees (auto-created)
```

## Usage

1. Open the dashboard at `http://localhost:3000`
2. Click the **refresh button** (circular arrow icon) to fetch issues from the Ready column
3. Tickets are automatically assessed — review the assessment summary and flow indicator (Direct or OpenSpec)
4. For simple tickets, click **Implement** to go straight to implementation
5. For complex tickets, click **Plan** to create OpenSpec artifacts, then review the draft PR
6. Click **Implement** to trigger implementation (optionally add instructions)
7. Once the PR is created, review and merge it on GitHub
8. Click **Archive** to close out the ticket, or **Dismiss** to discard it

At any stage you can **Refresh from GitHub** to pull the latest issue title and description, **Instruct** to give Claude guidance and re-run the current phase, **Dismiss** to discard a ticket, or **Retry** if something went wrong.
