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
- A `tickets` table (id, issue_number, repo, title, state, plan_summary, questions, pr_url, feedback, clarification_comment_id, description, created_at, updated_at)
- A `notifications` table (id, ticket_id, event_type, message, created_at)
- A `ticket_logs` table (id, ticket_id, stream, content, created_at)

Valid states: queued, assessing, assessed, needs_clarification, planning, plan_ready, approved, implementing, implemented, blocked, rejected, archived.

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

### Requirement: Sandbox network and filesystem configuration
The sandbox SHALL be configured with allowed network domains for package managers (Maven Central, npm registry) and writable filesystem paths for dependency caches (`~/.m2`, `~/.npm`). This allows build tools to resolve dependencies within the sandbox.

#### Scenario: Maven dependencies resolve in sandbox
- **WHEN** Claude Code runs `mvn` commands inside the sandbox
- **THEN** Maven can reach `repo.maven.apache.org` and `repo1.maven.org` and write to `~/.m2`

#### Scenario: npm dependencies resolve in sandbox
- **WHEN** Claude Code runs `npm` commands inside the sandbox
- **THEN** npm can reach `registry.npmjs.org` and write to `~/.npm`

### Requirement: Inner Claude MUST NOT bypass sandbox
The implementation prompt SHALL explicitly instruct Claude Code not to disable or bypass the sandbox. If a command fails due to sandbox restrictions, Claude SHALL report the failure rather than circumventing security measures.

#### Scenario: Sandbox instruction in implementation prompt
- **WHEN** `implement-ticket.sh` invokes Claude Code
- **THEN** the prompt includes an instruction to never disable the sandbox

### Requirement: Verification fixes minor issues
The verification step SHALL instruct Claude Code to fix ALL issues found, including minor, cosmetic, and non-blocking ones. Verification MUST NOT leave suggestions for later.

#### Scenario: Minor issues fixed during verification
- **WHEN** `/opsx:verify` finds minor issues (e.g., misleading translation keys, naming inconsistencies)
- **THEN** Claude fixes them immediately rather than flagging them as non-blocking

### Requirement: Destructive actions require user consent
Any destructive or non-reversible action MUST require explicit user consent before proceeding. This includes deleting remote branches, closing PRs, force-pushing, and dropping data. The system SHALL never perform these actions automatically.

#### Scenario: Remote branch not auto-deleted
- **WHEN** a ticket is restarted
- **THEN** the remote branch is NOT deleted — the user is warned to delete it manually

### Requirement: Rebase before push in implementation
The implementation script SHALL run `git pull --rebase` before pushing to handle cases where the remote branch has diverged (e.g., from planning commits). This prevents push rejections.

#### Scenario: Remote branch ahead of local
- **WHEN** the remote branch has commits not in the local worktree
- **THEN** `git pull --rebase` rebases local commits on top before pushing

### Requirement: Recovery of stuck tickets
The system SHALL automatically detect and recover tickets stuck in active states (`implementing`, `planning`, `assessing`) due to server restarts. Recovery runs as part of the `/api/tickets` poll cycle, throttled to at most once every 30 seconds.

#### Scenario: Server restarts during implementation
- **WHEN** the server restarts while a ticket is in `implementing` state
- **AND** the script had completed (JSON result in logs, no log activity for >2 minutes)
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
- **WHEN** a ticket is in an active state and logs have recent activity (within 2 minutes)
- **THEN** recovery does not intervene — the process is still running

#### Scenario: Process died without result
- **WHEN** a ticket is stuck in an active state with no parseable JSON result in logs
- **THEN** the ticket is marked as `blocked` with a message indicating the process died

### Requirement: Log streaming preserves newlines
The `claude-stream.sh` script SHALL append a newline after each streamed assistant message chunk. Each streaming event contains a complete message snapshot, and without newlines consecutive messages run together in the log output.

#### Scenario: Consecutive messages separated
- **WHEN** Claude Code streams multiple assistant message events
- **THEN** each message appears on a new line in the log output
