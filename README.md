# GitHub Ticket Automation

Automated pipeline that picks up GitHub issues from a Project board, plans them using Claude Code, and implements them as PRs — all controlled via a dashboard.

## How It Works

1. **Scan** — Fetches issues from the "Ready" column of a GitHub Project board
2. **Assess** — Claude Code evaluates if the ticket has enough detail to plan
3. **Plan** — Claude Code creates OpenSpec artifacts (proposal, design, specs, tasks) in a git worktree and opens a draft PR
4. **Review** — You review the plan on the dashboard and approve or reject
5. **Implement** — Claude Code implements the tasks, runs tests and linters, then marks the PR as ready for review
6. **Verify & Archive** — Post-implementation verification with up to 2 fix attempts, then archives the OpenSpec change

Each ticket gets its own git worktree for isolation. The dashboard shows real-time logs, ticket states, and provides approve/reject controls.

### Ticket States

`queued` → `assessing` → `assessed` → `planning` → `plan_ready` → `approved` → `implementing` → `pr_created`

At any point a ticket can move to `needs_clarification` or `blocked`, with questions posted as GitHub issue comments.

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
config.yaml              # Target repo and project board config
start.sh / stop.sh       # Dashboard lifecycle scripts
dashboard/               # Next.js dashboard (control plane)
  src/app/page.tsx       # Main UI
  src/app/api/           # API routes (scan, start, approve, etc.)
  src/lib/db.ts          # SQLite state management
  src/lib/github.ts      # GitHub API integration (GraphQL + CLI)
  src/lib/runner.ts      # Script execution with log streaming
scripts/                 # Pipeline scripts
  claude-stream.sh       # Central Claude CLI wrapper (streaming + sandbox check)
  assess-ticket.sh       # Ticket clarity assessment
  plan-ticket.sh         # OpenSpec planning via /opsx:ff
  implement-ticket.sh    # Implementation via /opsx:apply + verify + archive
openspec/                # OpenSpec artifacts and specs
```

## Usage

1. Open the dashboard at `http://localhost:3000`
2. Click **Scan** to fetch issues from the Ready column
3. Click **Start** on a ticket to begin planning
4. Review the draft PR with OpenSpec artifacts
5. Click **Approve** to trigger implementation, or **Reject** to discard
6. Once implementation completes, review and merge the PR on GitHub
