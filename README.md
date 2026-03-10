# GitHub Claudomator

*From issue to PR while you sip coffee*

Automated pipeline that picks up GitHub issues from a Project board, assesses and plans them using Claude Code, and implements them as PRs — all controlled via a real-time dashboard.

## How It Works

1. **Scan** — Fetches issues from the "Ready" column of a GitHub Project board and auto-clones the target repo if needed
2. **Assess** — Claude Code evaluates the ticket, determines if it has enough detail, and produces an assessment summary. If details are missing, it posts clarification questions as GitHub comments
3. **Plan** — Claude Code creates OpenSpec artifacts (proposal, design, specs, tasks) in a git worktree and opens a draft PR for review
4. **Review** — You review the plan on the dashboard, optionally provide instructions, then approve or reject
5. **Implement** — Claude Code implements the tasks in the worktree, runs tests and linters, then marks the PR as ready for review
6. **Verify & Archive** — Post-implementation verification with up to 2 fix attempts, then archives the OpenSpec change

Each ticket gets its own git worktree for isolation. The dashboard shows real-time streaming logs, ticket states, assessment/plan/implementation summaries, and provides action controls at every stage.

### Ticket States

```
queued → assessing → assessed → planning → plan_ready → approved → implementing → pr_created → archived
```

At any point a ticket can move to `needs_clarification` (with questions posted as GitHub comments) or `blocked` (with error details). Blocked tickets can be retried — the retry action automatically detects which stage to resume (assess, plan, or implement).

### Dashboard Actions

| Action | Description |
|---|---|
| **Refresh** | Scan the project board for new "Ready" issues |
| **Start** | Begin planning an assessed ticket |
| **Implement** | Approve a plan and trigger implementation |
| **Provide Feedback** | Add context before re-assessing |
| **Retry** | Retry the last failed stage (auto-detected) |
| **Restart** | Reset a ticket and delete its worktree |
| **Interrupt** | Kill a running pipeline process |
| **Sync with GitHub** | Pull latest issue title and description from GitHub |
| **Archive** | Mark a completed ticket as archived |

## Architecture: Headless Claude Code with Sandbox

The pipeline runs Claude Code in **headless mode** — no interactive terminal, no permission prompts. This is how each stage works under the hood:

### Execution flow

```
Dashboard (Next.js)
  → API route (e.g. /api/start)
    → runner.ts spawns bash script (e.g. assess-ticket.sh)
      → script calls claude-stream.sh with a prompt
        → claude -p "<prompt>" --output-format stream-json --dangerously-skip-permissions
          → Claude Code runs autonomously inside the sandbox
        → streams progress to stderr (visible in dashboard logs)
        → returns final JSON result to stdout
      → script parses result and outputs JSON
    → API route updates ticket state in SQLite
  → Dashboard polls /api/tickets every 5s for updates
```

### `--dangerously-skip-permissions`

This flag is **required** for headless (non-interactive) Claude Code. Without it, `claude -p` would hang waiting for the user to approve tool calls (file reads, bash commands, etc.). With this flag, all tool calls are auto-approved.

This flag is only safe when combined with **sandboxing**.

### Sandbox (OS-level isolation)

Sandboxing provides OS-level filesystem and network restrictions using **Seatbelt** (macOS) or **bubblewrap** (Linux). When enabled:

- Claude can only read/write within the project directory and its worktrees
- Network access is restricted
- Claude cannot access arbitrary files on the host system

Without sandbox, `--dangerously-skip-permissions` gives Claude unrestricted access — **never run without it**.

The `claude-stream.sh` wrapper enforces this by checking all `settings.json` locations for `"sandbox": { "enabled": true }` and refusing to run if sandbox is not found.

### `claude-stream.sh` — Central wrapper

All pipeline scripts route through `claude-stream.sh`, which:

1. **Verifies sandbox** is enabled before running (exits with error JSON if not)
2. **Resolves tool paths** — the sandbox shell doesn't source nvm/fnm, so the script finds `node`, `mvn`, `java` on the host PATH and injects `export PATH=...` into the prompt so Claude can run build tools
3. **Streams output** — runs `claude -p` with `--output-format stream-json`, pipes assistant messages to stderr (captured as dashboard logs), and captures the final result for stdout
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
- Restarting a ticket cleans up its worktree and branch

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) (`claude` command available)
- [GitHub CLI](https://cli.github.com/) (`gh` authenticated with repo and project **write** access)
- `jq` (for JSON parsing in scripts)

## Setup

### 1. Install dependencies

```bash
cd dashboard && npm install
```

### 2. Configure target repo

Edit `config.yaml`:

```yaml
target:
  repo: "owner/repo-name"
  project_number: 4
  columns:
    ready: "Ready"
    in_progress: "In progress"

pipeline:
  max_concurrent_assessments: 3

dashboard:
  port: 3000
```

### 3. Configure GitHub CLI token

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

### 4. Enable sandbox

Claude Code runs with `--dangerously-skip-permissions` for headless operation. Sandbox **must** be enabled to restrict filesystem and network access:

```bash
claude
# then type: /sandbox
```

Or add to `~/.claude/settings.json`:

```json
{
  "sandbox": {
    "enabled": true
  }
}
```

### 5. Start the dashboard

```bash
./start.sh
# Dashboard at http://localhost:3000
```

Stop with:

```bash
./stop.sh
```

## Project Structure

```
config.yaml              # Target repo, pipeline, and dashboard config
start.sh / stop.sh       # Dashboard lifecycle scripts
automation.db            # SQLite database (auto-created)
dashboard/               # Next.js dashboard (control plane)
  src/app/page.tsx       # Main UI — ticket list, detail panel, dialogs
  src/app/api/           # API routes:
    scan/                #   Scan project board for new tickets
    start/               #   Begin planning an assessed ticket
    approve/             #   Approve plan and trigger implementation
    reassess/            #   Re-assess with optional feedback
    retry/               #   Retry failed stage (assess/plan/implement)
    sync/                #   Sync ticket title/description from GitHub
    config/              #   Expose project name to frontend
    restart/             #   Reset ticket and clean up worktree
    interrupt/           #   Kill running pipeline process
    reject/archive/      #   State transitions
    tickets/logs/        #   Data endpoints
    notifications/       #   Notification management
  src/lib/
    db.ts                # SQLite state management
    github.ts            # GitHub API (GraphQL + REST via gh CLI)
    runner.ts            # Script execution with log streaming
    config.ts            # YAML config loader
    recovery.ts          # Stuck ticket recovery on startup
    assessment.ts        # Assessment formatting helpers
    parse-json.ts        # Robust JSON extraction from mixed output
scripts/                 # Pipeline scripts (invoked by runner.ts)
  assess-ticket.sh       # Ticket clarity assessment via Claude Code
  plan-ticket.sh         # OpenSpec planning via /opsx:ff
  implement-ticket.sh    # Implementation via /opsx:apply + verify + archive
  claude-stream.sh       # Central Claude CLI wrapper (streaming + sandbox)
  download-images.sh     # Extract and download images from issue markdown
  restart-ticket.sh      # Worktree cleanup for ticket restart
openspec/                # OpenSpec artifacts and specs
work/                    # Cloned target repo (auto-created)
```

## Usage

1. Open the dashboard at `http://localhost:3000`
2. Click **Refresh** to fetch issues from the Ready column
3. Tickets are automatically assessed — review the assessment summary
4. Click **Start** on an assessed ticket to begin planning
5. Review the draft PR with OpenSpec artifacts
6. Click **Implement** to trigger implementation (optionally add instructions)
7. Once the PR is created, review and merge it on GitHub
8. Click **Archive** to close out the ticket

At any stage you can **Sync with GitHub** to pull the latest issue title and description, **Provide Feedback** to add context, or **Retry** if something went wrong.
