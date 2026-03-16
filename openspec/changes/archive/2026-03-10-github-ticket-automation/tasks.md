## 1. Project Setup

- [x] 1.1 Update `config.yaml` at the project root with the target repo/project board configuration schema (target.repo, target.project_number, target.ready_column, dashboard.port)
- [x] 1.2 Add `.gitignore` entries for `work/`, `dashboard/node_modules/`, and the SQLite database file
- [x] 1.3 Create `scripts/` directory with placeholder scripts

## 2. Dashboard Setup

- [x] 2.1 Initialize Next.js app in `dashboard/` using `npx create-next-app` with TypeScript and Tailwind CSS (App Router)
- [x] 2.2 Install `better-sqlite3` and `@types/better-sqlite3` dependencies
- [x] 2.3 Create `dashboard/src/lib/db.ts` — SQLite database initialization with `tickets` table (id, issue_number, repo, title, state, plan_summary, questions, pr_url, created_at, updated_at) and `notifications` table (id, ticket_id, event_type, message, created_at)
- [x] 2.4 Create `dashboard/src/lib/github.ts` — helper functions: `fetchReadyTickets(repo, projectNumber, readyColumn)` using `gh api graphql`, `postIssueComment(repo, issueNumber, body)` using `gh issue comment`
- [x] 2.5 Create `dashboard/src/lib/config.ts` — read and validate `config.yaml` from the project root
- [x] 2.6 Create `dashboard/src/lib/runner.ts` — spawn pipeline scripts as child processes, capture output, post results back to the database

## 3. Dashboard API Routes

- [x] 3.1 Create `POST /api/hooks` route — receives status updates from pipeline scripts (ticket number, new state, data), updates SQLite, creates notification
- [x] 3.2 Create `GET /api/tickets` route — returns all tickets with their current state from SQLite
- [x] 3.3 Create `POST /api/scan` route — triggers the fetch-tickets + assess pipeline for new "Ready" column tickets
- [x] 3.4 Create `POST /api/approve` route — accepts ticket ID, updates state to `approved`, spawns implement-ticket script via runner
- [x] 3.5 Create `POST /api/reject` route — accepts ticket ID, updates state to `rejected`
- [x] 3.6 Create `POST /api/reassess` route — accepts ticket ID, re-runs assessment including latest GitHub comments
- [x] 3.7 Create `GET /api/notifications` route — returns recent notifications from SQLite

## 4. Dashboard UI

- [x] 4.1 Create the main dashboard page showing ticket list with state badges, grouped or sorted by state
- [x] 4.2 Add "Scan for Tickets" button that calls `POST /api/scan` and refreshes the ticket list
- [x] 4.3 Add ticket detail panel showing plan summary (for `plan_ready`), questions (for `needs_clarification`), PR link (for `implemented`)
- [x] 4.4 Add "Approve" and "Reject" buttons for tickets in `plan_ready` state
- [x] 4.5 Add "Re-assess" button for tickets in `needs_clarification` state
- [x] 4.6 Add notification feed showing recent pipeline events with ticket number, event type, and timestamp
- [x] 4.7 Add auto-refresh (polling every 5 seconds) to keep dashboard state current

## 5. Pipeline Scripts

- [x] 5.1 Create `scripts/fetch-tickets.sh` — reads config.yaml, runs `gh api graphql` to fetch issues from the Ready column, outputs JSON array to stdout. Also handles cloning/updating the target repo in `work/<repo-name>/`.
- [x] 5.2 Create `scripts/assess-ticket.sh` — takes issue number, title, body, and comments as input. Invokes `claude -p` with a prompt asking to evaluate ticket clarity. Outputs structured JSON with `status` (clear/needs_clarification) and optional `questions` array. Posts questions to GitHub issue if unclear.
- [x] 5.3 Create `scripts/plan-ticket.sh` — takes issue number and ticket description as input. Runs `claude -p "/opsx:ff <description>"` from the target repo directory. Captures plan output. Posts plan summary to GitHub issue. Outputs structured JSON with status and plan summary.
- [x] 5.4 Create `scripts/implement-ticket.sh` — takes issue number and change name as input. Runs `claude -p "/opsx:apply" --sandbox --isolation worktree` from the target repo directory. Creates PR via `gh pr create`. Posts PR link to GitHub issue. Outputs structured JSON with status and PR URL.

## 6. Integration Wiring

- [x] 6.1 Wire `POST /api/scan` to run fetch-tickets.sh, then for each new ticket create a DB record and run assess-ticket.sh, then for clear tickets run plan-ticket.sh — all via the runner
- [x] 6.2 Wire `POST /api/approve` to run implement-ticket.sh via the runner
- [x] 6.3 Wire `POST /api/reassess` to re-run assess-ticket.sh with latest issue comments via the runner
- [x] 6.4 Ensure all scripts POST status updates to `http://localhost:3000/api/hooks` after completing their stage
