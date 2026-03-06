## ADDED Requirements

### Requirement: Auto-assess, manual-plan pipeline
Importing tickets SHALL automatically trigger assessment. The user MUST explicitly click "Start" on an `assessed` ticket to begin planning. The user MUST explicitly click "Implement" to begin implementation.

#### Scenario: Imported tickets are auto-assessed
- **WHEN** tickets are imported via "Import Tickets"
- **THEN** each new ticket is automatically assessed, transitioning through `queued` → `assessing` → `assessed` (or `needs_clarification`)

#### Scenario: Planning requires explicit start
- **WHEN** a ticket is in `assessed` state
- **THEN** planning only begins when the user clicks "Start"

#### Scenario: Implementation requires explicit approval
- **WHEN** a ticket is in `plan_ready` state
- **THEN** implementation only begins when the user clicks "Implement"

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

### Requirement: MANDATORY sandbox with --dangerously-skip-permissions
All `claude -p` invocations MUST have sandbox enabled in the Claude Code settings. The `--dangerously-skip-permissions` flag bypasses tool-level permission prompts, while the sandbox provides OS-level filesystem and network isolation (Seatbelt on macOS, bubblewrap on Linux). Sandbox is configured via `settings.json` or the `/sandbox` command — it is NOT a CLI flag.

#### Scenario: Sandbox enabled
- **WHEN** headless Claude Code runs with `--dangerously-skip-permissions`
- **THEN** sandbox MUST be enabled in the environment's Claude Code settings

#### Scenario: Sandbox restricts access
- **WHEN** Claude Code runs inside the sandbox
- **THEN** it can only write to the working directory (worktree) and access approved network domains

### Requirement: Runner spawns pipeline scripts from dashboard
The dashboard's runner module SHALL spawn pipeline scripts as child processes, capturing stdout/stderr. The runner SHALL accept an optional `ticketId` parameter to stream output chunks to the `ticket_logs` database table in real-time.

#### Scenario: Runner spawns planning
- **WHEN** the user clicks "Start" on an assessed ticket
- **THEN** the runner spawns `scripts/plan-ticket.sh` with the ticket data and streams output to the ticket's log

#### Scenario: Runner spawns implementation
- **WHEN** the user clicks "Implement" on a plan_ready ticket
- **THEN** the runner spawns `scripts/implement-ticket.sh` with the ticket data and streams output to the ticket's log

#### Scenario: Runner spawns re-assessment
- **WHEN** the user clicks "Re-assess" on a needs_clarification ticket
- **THEN** the runner spawns `scripts/assess-ticket.sh` with the ticket data and streams output to the ticket's log

### Requirement: Per-ticket log streaming
The runner SHALL write stdout/stderr chunks from pipeline scripts to the `ticket_logs` database table as they arrive. The dashboard SHALL expose a `GET /api/logs?ticket_id=X&after=Y` endpoint for incremental log fetching. Logs are cleared when a new pipeline stage starts for a ticket.

#### Scenario: Log chunks stored in real-time
- **WHEN** a pipeline script produces output
- **THEN** each chunk is inserted into the `ticket_logs` table with the ticket ID and stream type (stdout/stderr)

#### Scenario: Logs cleared on new stage
- **WHEN** a new pipeline stage starts for a ticket (assessment, planning, or implementation)
- **THEN** previous log entries for that ticket are deleted

#### Scenario: Incremental log fetching
- **WHEN** the dashboard polls `GET /api/logs?ticket_id=X&after=Y`
- **THEN** only log entries with ID > Y are returned

### Requirement: SQLite database schema
The system SHALL maintain a SQLite database with:
- A `tickets` table (id, issue_number, repo, title, state, plan_summary, questions, pr_url, created_at, updated_at)
- A `notifications` table (id, ticket_id, event_type, message, created_at)
- A `ticket_logs` table (id, ticket_id, stream, content, created_at)

Valid states: queued, assessing, assessed, needs_clarification, planning, plan_ready, approved, implementing, pr_created, blocked, rejected.

#### Scenario: Ticket record created on import
- **WHEN** a new ticket is imported
- **THEN** a row is inserted into the `tickets` table with state `queued`

#### Scenario: Notification created on state change
- **WHEN** a ticket's state changes
- **THEN** a row is inserted into the `notifications` table

#### Scenario: Log entry created on script output
- **WHEN** a pipeline script produces stdout/stderr
- **THEN** a row is inserted into the `ticket_logs` table

#### Scenario: Log entry created on hook event
- **WHEN** Claude Code completes a tool use and the HTTP hook fires
- **THEN** a row is inserted into the `ticket_logs` table with `stream = 'hook'`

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
The system SHALL provide `start.sh` and `stop.sh` scripts to manage the dashboard process. Logs SHALL be written to `dashboard.log`. The stop script SHALL only kill the dashboard process, not other dev servers.

#### Scenario: Start dashboard
- **WHEN** the user runs `./start.sh`
- **THEN** the dashboard starts in the background and logs to `dashboard.log`

#### Scenario: Stop dashboard
- **WHEN** the user runs `./stop.sh`
- **THEN** only the dashboard process started by `start.sh` is killed
