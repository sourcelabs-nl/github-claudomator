# Pipeline Orchestration

## Purpose
Orchestrate the end-to-end ticket automation pipeline, managing ticket lifecycle states, spawning pipeline scripts, streaming logs, persisting data, and ensuring robust recovery from failures.
## Requirements
### Requirement: Auto-assess, manual-plan pipeline
Importing tickets SHALL automatically trigger assessment. The user MUST explicitly click "Plan" on an `assessed` or `blocked` ticket to begin planning. The user MUST explicitly click "Implement" to begin implementation. For assessed tickets, the user MAY choose to implement directly (skipping planning) or to plan first — both options SHALL be available regardless of the assessed complexity.

#### Scenario: Imported tickets are auto-assessed
- **WHEN** tickets are imported via "Refresh"
- **THEN** each new ticket is automatically assessed in concurrent batches (controlled by `max_concurrent_pipelines` config), transitioning through `queued` → `assessing` → `assessed` (or `needs_clarification`)

#### Scenario: Planning requires explicit start
- **WHEN** a ticket is in `assessed` or `blocked` state
- **THEN** planning only begins when the user clicks "Plan"

#### Scenario: Implementation requires explicit approval
- **WHEN** a ticket is in `plan_ready` state
- **THEN** implementation only begins when the user clicks "Implement"

#### Scenario: Direct implementation from assessed state
- **WHEN** a ticket is in `assessed` state
- **AND** the user clicks "Implement"
- **THEN** the ticket transitions directly from `assessed` to `implementing` (skipping `planning`, `plan_ready`, and `approved` states)

### Requirement: MANDATORY --dangerously-skip-permissions on all Claude invocations
All `claude -p` invocations in pipeline scripts MUST include the `--dangerously-skip-permissions` flag. Without this flag, Claude Code will hang waiting for interactive permission prompts, which is impossible in headless mode.

#### Scenario: Planning script uses correct flags
- **WHEN** `plan-ticket.sh` invokes Claude Code
- **THEN** the command includes `--dangerously-skip-permissions`

#### Scenario: Assessment script uses correct flags
- **WHEN** `assess-ticket.sh` invokes Claude Code
- **THEN** the command includes `--dangerously-skip-permissions`

#### Scenario: Implementation script uses correct flags
- **WHEN** `implement-ticket.sh` invokes Claude Code
- **THEN** the command includes `--dangerously-skip-permissions`

#### Scenario: Missing flag causes failure
- **WHEN** a script invokes `claude -p` without `--dangerously-skip-permissions`
- **THEN** the invocation hangs indefinitely and MUST be treated as a bug

### Requirement: Worktree-based isolation
Each ticket SHALL get its own git worktree at `work/worktrees/<change-name>/` for both planning and implementation. This enables parallel processing of multiple tickets without conflicts.

#### Scenario: Parallel planning
- **WHEN** the user starts planning for two tickets simultaneously
- **THEN** each runs in its own worktree without interfering with the other

### Requirement: Configurable isolation with --dangerously-skip-permissions
All `claude -p` invocations SHOULD have isolation enabled (sandbox, Docker, or equivalent). The `--dangerously-skip-permissions` flag bypasses tool-level permission prompts, while isolation provides OS-level filesystem and network restrictions. Isolation mode is configured via `config.yaml` under `isolation.mode`. When set to `none`, the pipeline SHALL still function but the dashboard SHALL display a warning.

#### Scenario: Sandbox mode enabled
- **WHEN** `isolation.mode` is `sandbox`
- **AND** headless Claude Code runs with `--dangerously-skip-permissions`
- **THEN** sandbox SHOULD be enabled in `~/.claude/settings.json`
- **AND** the dashboard SHALL warn if it is not

#### Scenario: Docker mode enabled
- **WHEN** `isolation.mode` is `docker`
- **THEN** Claude Code runs inside a Docker container which provides isolation
- **AND** no sandbox configuration is needed in `settings.json`

#### Scenario: No isolation mode
- **WHEN** `isolation.mode` is `none`
- **THEN** Claude Code runs directly on the host without isolation
- **AND** the dashboard SHALL display a persistent warning

### Requirement: Runner spawns pipeline scripts from dashboard
The dashboard's runner module SHALL spawn pipeline scripts as detached child processes, capturing stdout/stderr. The runner SHALL accept an optional `ticketId` parameter to stream output chunks to the `ticket_logs` database table in real-time. Process PIDs are stored in the database for interrupt and recovery support.

#### Scenario: Runner spawns planning
- **WHEN** the user clicks "Plan" on an assessed ticket
- **THEN** the runner spawns `scripts/plan-ticket.sh` with the ticket data and streams output to the ticket's log

#### Scenario: Runner spawns implementation
- **WHEN** the user clicks "Implement" on a plan_ready ticket
- **THEN** the runner spawns `scripts/implement-ticket.sh` with the ticket data and streams output to the ticket's log

#### Scenario: Runner spawns re-assessment
- **WHEN** the user clicks "Re-assess" on a needs_clarification ticket
- **THEN** the runner spawns `scripts/assess-ticket.sh` with the ticket data and streams output to the ticket's log

#### Scenario: PID stored for process management
- **WHEN** a pipeline script is spawned
- **THEN** its PID is stored on the ticket record for interrupt and recovery support

### Requirement: Per-ticket log streaming
The runner SHALL write stdout/stderr chunks from pipeline scripts to the `ticket_logs` database table as they arrive. The dashboard SHALL expose a `GET /api/logs?ticket_id=X&after=Y` endpoint for incremental log fetching. When a new pipeline stage starts, a visual stage divider is appended to the logs (logs are preserved, not cleared).

#### Scenario: Log chunks stored in real-time
- **WHEN** a pipeline script produces output
- **THEN** each chunk is inserted into the `ticket_logs` table with the ticket ID and stream type (stdout/stderr)

#### Scenario: Timestamped stage divider appended on new stage
- **WHEN** a new pipeline stage starts for a ticket (assessment, planning, or implementation)
- **THEN** a timestamped visual divider `--- [YYYY-MM-DD HH:MM:SS] Stage ---` is appended to the ticket's logs
- **AND** previous log entries are preserved (not deleted)

#### Scenario: Logs cleared on restart
- **WHEN** a ticket is restarted
- **THEN** all log entries for that ticket are deleted

#### Scenario: Incremental log fetching
- **WHEN** the dashboard polls `GET /api/logs?ticket_id=X&after=Y`
- **THEN** only log entries with ID > Y are returned

### Requirement: SQLite database schema
The system SHALL maintain a SQLite database with:
- A `tickets` table (id, issue_number, repo, title, state, assessment_summary, plan_summary, implementation_summary, questions, pr_url, feedback, clarification_comment_id, assessment_comment_id, description, pid, complexity, openspec_available, created_at, updated_at)
- A `notifications` table (id, ticket_id, event_type, message, created_at)
- A `ticket_logs` table (id, ticket_id, stream, content, created_at)

Valid states: queued, assessing, assessed, needs_clarification, planning, plan_ready, approved, implementing, implemented, blocked, dismissed, archived.

The database uses WAL mode for concurrent read/write access. Migrations are handled by Drizzle ORM — `migrate()` is called on startup to apply any pending migrations from `dashboard/drizzle/`.

#### Scenario: Ticket record created on import
- **WHEN** a new ticket is imported
- **THEN** a row is inserted into the `tickets` table with state `queued`

#### Scenario: Ticket stores openspec_available
- **WHEN** a ticket is created or updated during scan
- **THEN** the `openspec_available` column reflects whether the target repo has an `openspec/` directory

#### Scenario: Notification created on state change
- **WHEN** a ticket's state changes
- **THEN** a row is inserted into the `notifications` table

#### Scenario: Log entry created on script output
- **WHEN** a pipeline script produces stdout/stderr
- **THEN** a row is inserted into the `ticket_logs` table

#### Scenario: Log entry created on hook event
- **WHEN** Claude Code completes a tool use and the HTTP hook fires
- **THEN** a row is inserted into the `ticket_logs` table with `stream = 'hook'`

### Requirement: Worktree hook provisioning
Pipeline scripts that run Claude in a worktree SHALL provision a PostToolUse HTTP hook in the worktree's `.claude/settings.json` via `ensure_worktree_hooks()` in `common.sh`. The hook URL SHALL point to the dashboard's `/api/hooks` endpoint. When the isolation mode is `docker`, the hook URL SHALL use `host.docker.internal` instead of `localhost` so the container can reach the host dashboard. Hooks SHALL NOT be committed to the project-level `.claude/settings.json`.

#### Scenario: Hook provisioned in worktree
- **WHEN** a pipeline script prepares a worktree for Claude execution
- **THEN** the worktree's `.claude/settings.json` contains a PostToolUse hook pointing to `http://localhost:3000/api/hooks`

#### Scenario: Hook URL adjusted for Docker isolation
- **WHEN** `ISOLATION_MODE` is `docker`
- **THEN** the hook URL uses `host.docker.internal` instead of `localhost`

#### Scenario: Hook merged with existing settings
- **WHEN** the worktree already has a `.claude/settings.json` (e.g. from OpenSpec skill provisioning)
- **THEN** the hooks are merged into the existing file rather than overwriting it

#### Scenario: Sandbox disabled in Docker isolation mode
- **WHEN** `ISOLATION_MODE` is `docker`
- **THEN** `ensure_worktree_hooks()` SHALL override `sandbox.enabled` to `false` in the worktree's `.claude/settings.json`
- **AND** Claude Code SHALL not attempt OS-level sandboxing inside the container (Docker itself provides isolation)

### Requirement: Robust JSON parsing of script output
The dashboard API routes SHALL extract the last JSON object from script stdout, since git and gh CLI output may precede the final JSON result from `jq`. The parsing uses `lastIndexOf("\n{")` to find the last JSON block rather than parsing all of stdout.

#### Scenario: Script output contains git noise before JSON
- **WHEN** a pipeline script outputs git progress messages followed by a JSON result
- **THEN** the API route extracts and parses only the last JSON object

#### Scenario: Script output is pure JSON
- **WHEN** a pipeline script outputs only the JSON result
- **THEN** the API route parses it directly

### Requirement: Script stderr is not suppressed
Pipeline scripts SHALL NOT redirect Claude Code's stderr to `/dev/null`. Claude's stderr output (progress messages) SHALL flow through to the runner for capture in the ticket log. Scripts SHALL echo progress markers (e.g., "Starting Claude Code planning...") to stderr.

#### Scenario: Claude stderr visible in logs
- **WHEN** Claude Code runs in a pipeline script
- **THEN** its stderr output is captured by the runner and stored in the ticket log

### Requirement: Start and stop scripts
The system SHALL provide `start.sh` and `stop.sh` scripts to manage the dashboard process. Logs SHALL be written to `dashboard.log`. The start script SHALL stop any existing instance before starting. The stop script SHALL kill the tracked process and fall back to killing any process on port 3000.

#### Scenario: Start dashboard
- **WHEN** the user runs `./start.sh`
- **THEN** any existing instance is stopped first
- **AND** the dashboard starts in the background and logs to `dashboard.log`

#### Scenario: Stop dashboard
- **WHEN** the user runs `./stop.sh`
- **THEN** the tracked process is killed (including child processes)
- **AND** as a fallback, any process still on port 3000 is killed

#### Scenario: Orphaned server cleanup
- **WHEN** the PID file is stale or missing but a process is running on port 3000
- **THEN** `./stop.sh` kills it via the port fallback

### Requirement: Central sandbox prohibition via claude-stream.sh
The `claude-stream.sh` wrapper SHALL prepend a sandbox bypass prohibition instruction to the prompt ONLY when running in `sandbox` isolation mode. In `docker` or `none` mode, the prohibition hint SHALL be omitted.

#### Scenario: Sandbox hint prepended in sandbox mode
- **WHEN** any pipeline script calls `claude-stream.sh` with `isolation.mode` set to `sandbox`
- **THEN** the prompt is prefixed with an instruction telling Claude to never disable or bypass the sandbox

#### Scenario: Sandbox hint omitted in docker mode
- **WHEN** any pipeline script calls `claude-stream.sh` with `isolation.mode` set to `docker`
- **THEN** no sandbox prohibition is prepended to the prompt

#### Scenario: Sandbox hint omitted in none mode
- **WHEN** any pipeline script calls `claude-stream.sh` with `isolation.mode` set to `none`
- **THEN** no sandbox prohibition is prepended to the prompt

### Requirement: PATH resolution for sandboxed environments
The `claude-stream.sh` wrapper SHALL detect the host paths for `node`, `mvn`, and `java` and prepend an `export PATH` instruction to the prompt ONLY when running in `sandbox` isolation mode. In `docker` mode, tools are available on PATH inside the container. In `none` mode, tools are available on the host PATH natively.

#### Scenario: PATH hint in sandbox mode
- **WHEN** `isolation.mode` is `sandbox` and `node` is available on the host PATH
- **THEN** its directory is included in the PATH export instruction in the prompt

#### Scenario: PATH hint omitted in docker mode
- **WHEN** `isolation.mode` is `docker`
- **THEN** no PATH export instruction is prepended to the prompt

#### Scenario: PATH hint omitted in none mode
- **WHEN** `isolation.mode` is `none`
- **THEN** no PATH export instruction is prepended to the prompt

### Requirement: FIFO-based streaming with cleanup
The `claude-stream.sh` wrapper SHALL use a named pipe (FIFO) to stream Claude's output and track the Claude process PID. It SHALL trap SIGTERM/SIGINT for clean shutdown when the dashboard interrupts a ticket.

#### Scenario: Clean shutdown on interrupt
- **WHEN** the dashboard sends SIGTERM to the process
- **THEN** the Claude process is killed and the FIFO is cleaned up

### Requirement: Claude run timestamps
The `claude-stream.sh` wrapper SHALL log a timestamped start and finish message to stderr for each Claude invocation, using the same divider format as stage dividers: `--- [YYYY-MM-DD HH:MM:SS] Claude run started ---` and `--- [YYYY-MM-DD HH:MM:SS] Claude run finished ---`.

#### Scenario: Claude run start logged
- **WHEN** `claude-stream.sh` is about to invoke Claude Code
- **THEN** it logs `--- [YYYY-MM-DD HH:MM:SS] Claude run started ---` to stderr

#### Scenario: Claude run finish logged
- **WHEN** Claude Code finishes (regardless of success or failure)
- **THEN** it logs `--- [YYYY-MM-DD HH:MM:SS] Claude run finished ---` to stderr

### Requirement: Cost and duration logging
The `claude-stream.sh` wrapper SHALL extract and log the cost (in USD) and duration (in ms) from the `result` streaming event to stderr for visibility in the dashboard logs.

#### Scenario: Cost logged after completion
- **WHEN** Claude Code finishes and emits a result event
- **THEN** the cost and duration are logged to stderr

### Requirement: Verification fixes minor issues
The verification step SHALL instruct Claude Code to fix ALL issues found, including minor, cosmetic, and non-blocking ones. Verification MUST NOT leave suggestions for later.

#### Scenario: Minor issues fixed during verification
- **WHEN** `/openspec-verify-change` finds minor issues (e.g., misleading translation keys, naming inconsistencies)
- **THEN** Claude fixes them immediately rather than flagging them as non-blocking

### Requirement: Destructive actions require user consent
Any destructive or non-reversible action MUST require explicit user consent before proceeding. This includes deleting remote branches, closing PRs, force-pushing, and dropping data. The system SHALL never perform these actions automatically.

#### Scenario: Full cleanup on restart
- **WHEN** a ticket is restarted
- **THEN** the PR is closed, the remote branch is deleted, the worktree and local branch are removed, all ticket state (summaries, comment IDs, logs) is cleared, and the ticket is set to `queued` for re-assessment
- **NOTE** the user clicks "Restart" in the dashboard, which serves as explicit consent for these destructive actions

### Requirement: Rebase worktree onto main before planning and implementation
Both the planning and implementation scripts SHALL rebase the worktree onto `origin/main` (via the shared `sync_with_main` helper in `common.sh`) before starting Claude Code. This ensures assessments, plans, and implementations are always based on the latest codebase, preventing stale code from causing incorrect results.

#### Scenario: Worktree synced before planning
- **WHEN** planning starts in a worktree
- **THEN** `sync_with_main` rebases the branch onto the latest `origin/main`

#### Scenario: Worktree synced before implementation
- **WHEN** implementation starts in a worktree
- **THEN** `sync_with_main` rebases the branch onto the latest `origin/main`

### Requirement: Rebase before push in implementation
The implementation script SHALL run `git pull --rebase` before pushing to handle cases where the remote branch has diverged (e.g., from planning commits). This prevents push rejections.

#### Scenario: Remote branch ahead of local
- **WHEN** the remote branch has commits not in the local worktree
- **THEN** `git pull --rebase` rebases local commits on top before pushing

### Requirement: Recovery of stuck tickets
The system SHALL automatically detect and recover tickets stuck in active states (`implementing`, `planning`, `assessing`) due to server restarts. Recovery runs as part of the `/api/tickets` poll cycle, throttled to at most once every 30 seconds.

#### Scenario: Server restarts during implementation
- **WHEN** the server restarts while a ticket is in `implementing` state
- **AND** the script had completed (JSON result in logs, no log activity for >10 minutes)
- **THEN** the system parses the JSON result from the ticket logs and transitions the ticket to the correct state (`implemented` or `blocked`)

#### Scenario: Server restarts during planning
- **WHEN** the server restarts while a ticket is in `planning` state
- **AND** the script had completed
- **THEN** the system recovers the ticket to `plan_ready`, `needs_clarification`, or `blocked` based on the result

#### Scenario: Server restarts during assessment
- **WHEN** the server restarts while a ticket is in `assessing` state
- **AND** the script had completed
- **THEN** the system recovers the ticket to `assessed` or `needs_clarification` based on the result

#### Scenario: Process still running
- **WHEN** a ticket is in an active state and logs have recent activity (within 10 minutes)
- **THEN** recovery does not intervene — the process is still running

#### Scenario: Process died without result
- **WHEN** a ticket is stuck in an active state with no parseable JSON result in logs and no recent log activity
- **THEN** the ticket is marked as `blocked` with a message indicating the process died

#### Scenario: No log entries at all
- **WHEN** a ticket is stuck in an active state with zero log entries
- **THEN** recovery skips the ticket (it may have just started)

### Requirement: Log streaming preserves newlines
The `claude-stream.sh` script SHALL append a newline after each streamed assistant message chunk. Each streaming event contains a complete message snapshot, and without newlines consecutive messages run together in the log output.

#### Scenario: Consecutive messages separated
- **WHEN** Claude Code streams multiple assistant message events
- **THEN** each message appears on a new line in the log output

### Requirement: Store complexity classification
The system SHALL store the `complexity` field from the assessment result on the ticket record. The `tickets` database table SHALL have a `complexity` column (TEXT, nullable). The complexity value is set during assessment and used by the dashboard to inform the user's decision.

#### Scenario: Complexity stored on assessment
- **WHEN** a ticket is assessed as `"clear"` with a `complexity` value
- **THEN** the `complexity` field is stored on the ticket record

#### Scenario: Complexity nullable for legacy tickets
- **WHEN** a ticket was assessed before the complexity feature existed
- **THEN** the `complexity` field is `NULL`

### Requirement: Worktree creation for direct implementation
When implementation is triggered for a ticket without an existing worktree or remote branch (direct implementation from assessed state), the implementation script SHALL create a fresh worktree and branch from the default branch instead of failing with an error.

#### Scenario: Direct implementation creates fresh worktree
- **WHEN** implementation starts for an assessed ticket with no prior planning
- **AND** no remote branch exists for the ticket
- **THEN** the script creates a new branch and worktree from the default branch

#### Scenario: Existing worktree reused
- **WHEN** implementation starts for a ticket that already has a worktree (e.g., from planning)
- **THEN** the existing worktree is used as before

