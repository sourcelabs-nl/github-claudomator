## Context

This is a greenfield project in the `automation` repo. There is no existing application code — only OpenSpec configuration and skills. The goal is to build an automated pipeline that takes GitHub issues from a project board, assesses them, plans via OpenSpec, and implements via Claude Code headless mode. The user interacts primarily through a dashboard.

Key constraints:
- Claude Code CLI must be installed and available on the machine running the pipeline
- GitHub CLI (`gh`) must be authenticated with access to the target repo
- The target repo is cloned into a `work/` directory — the automation repo itself is not the target
- Next.js for the dashboard (user preference), NPM as package manager
- Shell scripts for orchestration (simple, no framework overhead)

## Goals / Non-Goals

**Goals:**
- Scan a configurable GitHub Project board for tickets in a "Ready" column
- Assess ticket clarity using Claude Code headless and surface questions when unclear
- Generate OpenSpec plans for clear tickets using Claude Code headless
- Let the user approve plans via a dashboard before implementation begins
- Run implementation in isolated worktrees with sandbox mode, producing PRs
- Show pipeline state and notifications on both the dashboard and GitHub issues

**Non-Goals:**
- Scheduled/cron execution (manual trigger only for MVP, scheduling is a future enhancement)
- Multi-user support or authentication on the dashboard
- Handling merge conflicts or iterating on PR review feedback
- Running tests or CI validation as part of the pipeline
- Supporting non-GitHub issue trackers

## Decisions

### 1. Next.js with API routes as the dashboard + backend

**Decision**: Use a single Next.js app for both the dashboard UI and the API backend (via route handlers).

**Rationale**: Avoids running a separate backend server. The API routes handle webhook events from scripts, serve ticket state, and trigger pipeline stages. The user already prefers Next.js for React projects.

**Alternative considered**: Separate Express API + static frontend — adds deployment complexity for no benefit at this scale.

### 2. SQLite via better-sqlite3 for state management

**Decision**: Use SQLite with `better-sqlite3` (synchronous API) for tracking ticket state.

**Rationale**: Zero infrastructure, single file, perfect for a local automation tool. The synchronous API keeps the code simple — no async/await overhead for DB calls.

**Alternative considered**: JSON file — fragile under concurrent writes when multiple pipeline stages run in parallel. PostgreSQL — overkill for local tooling.

### 3. Shell scripts for pipeline stages, spawned by Next.js runner

**Decision**: Each pipeline stage (fetch, assess, plan, implement) is a shell script. The dashboard's API routes spawn these scripts as child processes via `runner.ts`.

**Rationale**: Shell scripts are the natural way to invoke `gh` CLI and `claude` CLI. The Next.js runner wraps `child_process.spawn`, captures output, and posts status updates back to the SQLite DB.

**Alternative considered**: Pure TypeScript with Octokit for GitHub API — works for fetching, but still needs shell for Claude Code CLI. Keeping everything in shell scripts makes the pipeline stages independently testable and debuggable.

### 4. GitHub Projects v2 GraphQL API for reading project board columns

**Decision**: Use the `gh api graphql` command to query GitHub Projects v2, which is the current standard for GitHub project boards.

**Rationale**: Classic project boards are deprecated. The GraphQL API lets us filter items by column (status field) directly.

### 5. One worktree per ticket for implementation isolation

**Decision**: Each ticket implementation runs `claude -p "/opsx:apply" --sandbox --isolation worktree` from the cloned target repo in `work/<repo>/`.

**Rationale**: Worktree isolation means parallel implementations don't conflict. Sandbox mode prevents accidental side effects. Each worktree gets its own branch and produces a single PR.

### 6. Dashboard as the state machine, GitHub as the communication channel

**Decision**: The dashboard (backed by SQLite) tracks the real pipeline state. GitHub issues receive comments for visibility but are not the source of truth for state transitions.

**Rationale**: Using GitHub labels/columns as state creates race conditions and makes the pipeline harder to reason about. The dashboard controls transitions (e.g., user clicks "Approve"), and scripts post summaries to GitHub as a side effect.

## Risks / Trade-offs

- **[Claude Code CLI availability]** The pipeline assumes `claude` CLI is installed and authenticated. If the CLI changes its interface, scripts break. -> Mitigation: Pin to known CLI version, keep invocations simple.
- **[GitHub API rate limits]** Frequent polling could hit rate limits. -> Mitigation: Manual trigger for MVP; when scheduling is added, use reasonable intervals (e.g., every 15 min).
- **[OpenSpec in headless mode]** The `/opsx:ff` skill may ask clarifying questions that can't be answered in headless mode. -> Mitigation: The assessment step filters out unclear tickets first. If planning still produces questions, capture them from the output and surface on the dashboard.
- **[Worktree cleanup]** Abandoned worktrees can accumulate. -> Mitigation: Clean up worktrees when tickets move to "done" or are rejected.
- **[Single machine]** The pipeline runs locally, not in CI. -> Mitigation: Acceptable for MVP. Future enhancement could run in GitHub Actions with Claude Code.
