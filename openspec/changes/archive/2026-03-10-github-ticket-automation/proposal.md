## Why

We want to automate the process of picking up feature requests from a GitHub Project board, assessing their clarity, planning implementation using OpenSpec, and executing that plan using Claude Code in headless mode. Today this is entirely manual — a developer reads the ticket, decides if it's clear, creates a plan, and implements it. By automating the pipeline, we can reduce toil and let developers focus on reviewing plans and PRs rather than the mechanical work of ticket triage and boilerplate implementation.

## What Changes

- Add a Next.js dashboard that serves as the control plane for the automation pipeline
- Add shell scripts that orchestrate the pipeline stages: fetching tickets, assessing clarity, planning (via OpenSpec), and implementing (via Claude Code headless)
- Add a `config.yaml` that defines which GitHub repo and project board to target
- Add SQLite-based state management to track ticket progress through the pipeline
- Add GitHub issue comment integration for communicating questions, plans, and status
- Add a dashboard notification system showing ticket states and pending actions
- Add an approval workflow where the user reviews plans on the dashboard and triggers implementation
- Each ticket implementation runs in its own worktree with sandbox isolation and produces a PR

## Capabilities

### New Capabilities
- `ticket-fetching`: Scan a GitHub Project board's "Ready" column for tickets using the GitHub API and clone/update the target repo
- `ticket-assessment`: Use Claude Code headless to evaluate whether a ticket has enough clarity (acceptance criteria, bounded scope, sufficient context) to proceed with planning
- `ticket-planning`: Use Claude Code headless to run OpenSpec `/opsx:ff` against a clear ticket, producing proposal/design/task artifacts for that ticket
- `ticket-implementation`: Use Claude Code headless with `--sandbox --isolation worktree` to run OpenSpec `/opsx:apply`, creating a branch and PR for the ticket
- `dashboard`: Next.js web app showing ticket pipeline state, notifications, approve/reject controls, and the ability to trigger pipeline stages
- `pipeline-orchestration`: Shell scripts and runner logic that connect the stages together, posting status updates to both the dashboard and GitHub issues

### Modified Capabilities

## Impact

- New `dashboard/` directory with a Next.js application
- New `scripts/` directory with shell scripts for each pipeline stage
- Updated `config.yaml` with target repo and project board configuration
- New `work/` directory (gitignored) for cloned target repos and worktrees
- Dependencies: Next.js, better-sqlite3, GitHub CLI (`gh`), Claude Code CLI
- Requires GitHub authentication via `gh auth` and Claude Code CLI installed
