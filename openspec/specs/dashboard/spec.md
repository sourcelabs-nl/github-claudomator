# Dashboard

## Purpose
Provide a web-based interface for managing the ticket automation pipeline, including importing tickets, monitoring pipeline state, reviewing plans, triggering implementation, and viewing real-time logs and notifications.
## Requirements
### Requirement: Refresh tickets from GitHub with auto-assessment and auto-archive
The dashboard SHALL provide an icon-only refresh button (with tooltip "Import issues from GitHub") that fetches all tickets from the configured GitHub Project board's "Ready" column, adds new tickets in a `queued` state with auto-assessment, updates existing ticket titles and descriptions, and auto-archives pre-work tickets that are no longer in the Ready column. The button icon SHALL animate (spin) while a scan is in progress.

#### Scenario: User refreshes tickets
- **WHEN** the user clicks the refresh button
- **THEN** all issues from the "Ready" column are added to the dashboard with state `queued`
- **AND** already-imported tickets have their title and description updated from GitHub
- **AND** each new ticket is automatically assessed in concurrent batches (controlled by `max_concurrent_pipelines` config)

#### Scenario: Auto-archive tickets removed from Ready column
- **WHEN** the user clicks "Refresh"
- **THEN** tickets in pre-work states (`queued`, `assessing`, `assessed`, `needs_clarification`) that are no longer in the Ready column are automatically archived
- **AND** a notification is created for each auto-archived ticket

#### Scenario: Auto-assessment succeeds
- **WHEN** a newly imported ticket is assessed as clear
- **THEN** the ticket transitions to `assessed` state with an assessment summary

#### Scenario: Auto-assessment needs clarification
- **WHEN** a newly imported ticket is assessed as unclear
- **THEN** the ticket transitions to `needs_clarification` state
- **AND** questions are posted as a GitHub issue comment

### Requirement: Sync with GitHub
The dashboard SHALL provide a "Refresh from GitHub" menu option for tickets in most states. Refreshing re-fetches the issue title and body from GitHub and updates the local ticket record.

#### Scenario: User refreshes a ticket from GitHub
- **WHEN** the user clicks "Refresh from GitHub" in the ticket menu
- **THEN** the latest issue title and body are fetched from GitHub and stored locally

### Requirement: Dark/light mode toggle
The dashboard SHALL provide a visible icon button in the header to toggle between dark and light mode. The preference SHALL be persisted to `localStorage` and applied on page load. Dark mode is the default.

#### Scenario: User toggles to light mode
- **WHEN** the user clicks the sun icon in the header
- **THEN** the dashboard switches to light mode
- **AND** the preference is saved to `localStorage`

#### Scenario: Theme persists across reloads
- **WHEN** the user reloads the page
- **THEN** the previously selected theme is applied

#### Scenario: Dark mode is default
- **WHEN** the user visits the dashboard for the first time
- **THEN** dark mode is active

### Requirement: Display ticket pipeline state
The dashboard SHALL display all tracked tickets with their current state (queued, assessing, assessed, needs_clarification, planning, plan_ready, implementing, implemented, blocked, dismissed, archived) and relevant details. The `rejected` state is removed from the state machine.

#### Scenario: Dashboard shows all tickets
- **WHEN** the user opens the dashboard
- **THEN** they see a list of all tracked tickets with their issue number, title, current state, and timestamp of last update

### Requirement: Display project name in header with project board link
The dashboard SHALL display the project name (from `config.yaml` `target.project_name`, falling back to the repo name) as the heading above the ticket list, linked to the GitHub project board. The page title SHALL be "GitHub Claudomator".

#### Scenario: Project name shown with board link
- **WHEN** the dashboard loads
- **THEN** it fetches the project name and project number from `/api/config`
- **AND** displays the project name as a link to `https://github.com/orgs/{org}/projects/{project_number}`

#### Scenario: Fallback to repo name
- **WHEN** `target.project_name` is not set in `config.yaml`
- **THEN** the dashboard uses the repository name as the project name

### Requirement: Manual approval before planning
The dashboard SHALL require explicit user action to start planning. A "Plan" button SHALL be shown on tickets in the `assessed` state based on flow availability. Planning does not begin until the user clicks "Plan".

#### Scenario: Plan button shown for OpenSpec-available repo (any complexity)
- **WHEN** a ticket is in `assessed` state
- **AND** the ticket has `openspec_available = true`
- **THEN** a "Plan" button is shown alongside the "Implement" button

#### Scenario: Plan button shown with opt-in for complex ticket in non-OpenSpec repo
- **WHEN** a ticket is in `assessed` state
- **AND** the ticket has `openspec_available = false`
- **AND** the ticket has `complexity = "complex"`
- **THEN** a "Plan" button is shown alongside the "Implement" button
- **AND** clicking "Plan" shows a confirm dialog: "This repo doesn't have OpenSpec. Provision it into the worktree for planning? The commands won't be committed to the repo."
- **AND** the user must confirm before planning begins

#### Scenario: Plan button hidden for simple ticket in non-OpenSpec repo
- **WHEN** a ticket is in `assessed` state
- **AND** the ticket has `openspec_available = false`
- **AND** the ticket has `complexity = "simple"`
- **THEN** only the "Implement" button is shown (no "Plan" button)

#### Scenario: Recommended action emphasis for OpenSpec-available complex ticket
- **WHEN** a ticket has `openspec_available = true` and `complexity = "complex"`
- **THEN** the "Plan" button is visually emphasized as the recommended action

#### Scenario: Recommended action emphasis for simple ticket
- **WHEN** a ticket has `complexity = "simple"` (regardless of OpenSpec availability)
- **THEN** the "Implement" button is visually emphasized as the recommended action

#### Scenario: Recommended action emphasis for non-OpenSpec complex ticket
- **WHEN** a ticket has `openspec_available = false` and `complexity = "complex"`
- **THEN** the "Implement" button is visually emphasized as the recommended action

#### Scenario: Confirm dialog when implementing directly with OpenSpec available
- **WHEN** the user clicks "Implement" on a ticket in `assessed` state
- **AND** the ticket has `openspec_available = true`
- **THEN** a confirm dialog is shown: "OpenSpec is available but no plan has been created. Implementing directly will skip structured specification, verification, and archiving. Continue without planning?"
- **AND** the user must confirm before the implementation dialog opens

#### Scenario: No confirm dialog when implementing without OpenSpec
- **WHEN** the user clicks "Implement" on a ticket in `assessed` state
- **AND** the ticket has `openspec_available = false`
- **THEN** the implementation dialog opens immediately without a confirmation prompt

### Requirement: Review plan via draft PR
The dashboard SHALL show a "Review Plan PR" link for tickets in `plan_ready` state, pointing to the draft PR on GitHub that contains the OpenSpec artifacts.

#### Scenario: User reviews a plan
- **WHEN** a ticket reaches `plan_ready` state
- **THEN** the dashboard shows a "Review Plan PR" link to the draft PR containing the OpenSpec artifacts

### Requirement: Trigger implementation after plan review
The dashboard SHALL provide an "Implement" button for tickets in `plan_ready` state. Clicking it opens a dialog where the user can optionally provide additional instructions, then triggers the implementation pipeline.

#### Scenario: User triggers implementation
- **WHEN** the user clicks "Implement" on a ticket in `plan_ready` state
- **THEN** an implementation dialog appears with an optional instructions text area
- **AND** clicking "Start Implementation" triggers the pipeline, passing any instructions to the implementation script

### Requirement: Re-assess tickets needing clarification
The dashboard SHALL provide an "Answer Questions" button for tickets in `needs_clarification` state. Clicking it opens a dialog with a question carousel guiding the user through each clarification question. On submission, answers are stored and the ticket is re-assessed with the new context.

#### Scenario: User answers clarification questions
- **WHEN** the user clicks "Answer Questions" on a ticket in `needs_clarification` state
- **THEN** a dialog opens guiding the user through each question one by one
- **AND** on submission, feedback is stored and the ticket is re-assessed with the new context

### Requirement: Interrupt running processes
The dashboard SHALL provide an "Interrupt" button for tickets in active states (`assessing`, `planning`, `implementing`). Interrupting kills the running Claude process, stops any associated Docker container, and marks the ticket as `blocked`.

#### Scenario: User interrupts a running pipeline
- **WHEN** the user clicks "Interrupt" on a ticket in an active state
- **THEN** the running process is killed (SIGTERM with SIGKILL escalation)
- **AND** any persistent Docker isolation container for this ticket is stopped and removed
- **AND** the ticket transitions to `blocked`

### Requirement: Reset dashboard
The dashboard SHALL provide a "Reset" button that clears all tickets and notifications from the database.

#### Scenario: User resets the dashboard
- **WHEN** the user clicks "Reset" and confirms
- **THEN** all tickets, notifications, and ticket logs are deleted from the database

### Requirement: Display notifications
The dashboard SHALL display a notification feed via a bell icon with a badge count (capped at 99+) showing recent pipeline events.

#### Scenario: New notification appears
- **WHEN** a pipeline stage completes for a ticket
- **THEN** a notification entry appears in the feed with the ticket number, event type, and timestamp

### Requirement: Auto-refresh dashboard state
The dashboard SHALL poll for updated ticket and notification data every 5 seconds.

#### Scenario: Dashboard reflects latest state
- **WHEN** a ticket's state changes via the API
- **THEN** the dashboard reflects the change within 5 seconds without manual page refresh

### Requirement: Per-ticket inline log panel
The dashboard SHALL display a collapsible log panel directly below each ticket that has log output. The panel streams stdout/stderr from the running pipeline script in near real-time. Logs are lazy-loaded — only fetched from the API when the panel is expanded. In the ticket list, the log panel uses a terminal-style header with traffic-light dot (green when live, red when idle) and monospace "output (live/idle)" label. In the detail panel, a standard collapsible section style is used.

#### Scenario: Log panel appears for tickets with logs
- **WHEN** a ticket has log entries in the database
- **THEN** a collapsible log panel toggle appears below that ticket

#### Scenario: Log panel starts collapsed
- **WHEN** a ticket has log entries
- **THEN** the log panel starts collapsed by default (for both active and completed tickets)

#### Scenario: Log panel is collapsible
- **WHEN** the user clicks the toggle on the log panel
- **THEN** the panel collapses or expands

#### Scenario: Logs are lazy-loaded
- **WHEN** the user expands a collapsed log panel
- **THEN** the logs are fetched from the API at that point, not on page load

#### Scenario: Log panel shows live indicator
- **WHEN** a ticket is in an active state (planning, implementing, assessing)
- **THEN** the log panel shows a "live" indicator

#### Scenario: Log panel has fixed height
- **WHEN** the log panel is expanded
- **THEN** it has a fixed height with internal scrolling, without causing the page to scroll

#### Scenario: Log panel auto-scrolls internally
- **WHEN** new log output arrives while the panel is expanded
- **THEN** the log container scrolls internally to show the latest output without scrolling the page

### Requirement: Formatted log output
The log panel SHALL format log content for readability instead of displaying raw text. JSON blocks SHALL be detected, parsed, and pretty-printed with indentation. Stage dividers and cost/duration metadata SHALL be visually styled.

#### Scenario: JSON blocks are rendered as human-readable text
- **WHEN** log output contains a JSON object or array (starting with `{` or `[`)
- **THEN** the JSON is parsed and rendered as human-readable key-value text (keys title-cased, nested objects flattened with `>` separators)
- **AND** it is visually distinguished with a left gray border accent

#### Scenario: Inline JSON is extracted and formatted
- **WHEN** a log line contains a text prefix followed by a JSON object (e.g. `API Error: 400 {"type":"error",...}`)
- **THEN** the prefix is rendered as plain text and the JSON portion is extracted, parsed, and rendered as human-readable text

#### Scenario: Multi-line JSON is handled correctly
- **WHEN** a JSON object spans multiple lines (e.g. arrays with line breaks between elements)
- **THEN** the formatter accumulates lines by tracking brace/bracket depth until the block is complete
- **AND** the complete block is parsed and rendered as human-readable text

#### Scenario: Invalid JSON-like text falls back to plain text
- **WHEN** accumulated lines starting with `{` or `[` do not form valid JSON
- **THEN** the lines are rendered as plain text without formatting errors

#### Scenario: Timestamped dividers are styled
- **WHEN** log output contains a timestamped divider line (e.g. `--- [2026-03-14 12:55:00] Re-assessment ---`, `--- [2026-03-14 12:55:00] Claude run started ---`)
- **THEN** it is rendered in cyan bold text at a slightly larger font size

#### Scenario: Legacy stage dividers are styled
- **WHEN** log output contains a legacy stage divider line without timestamp (e.g. `--- Planning ---`)
- **THEN** it is rendered in purple bold text at a slightly larger font size

#### Scenario: Cost/duration metadata is styled
- **WHEN** log output contains a cost line (e.g. `[Cost: $0.12, Duration: 3400ms]`)
- **THEN** it is rendered in green with medium font weight

#### Scenario: Stderr uses default text color
- **WHEN** the log contains stderr output
- **THEN** stderr lines are displayed in the default text color (white in dark mode)

#### Scenario: Hook events visually distinct
- **WHEN** the log contains hook events
- **THEN** hook lines are displayed in cyan

#### Scenario: Regular text is unaffected
- **WHEN** log output contains plain text lines (progress messages, file paths, etc.)
- **THEN** they are rendered as-is in the default text color

### Requirement: Ticket list sorted by actionable state
The dashboard SHALL sort tickets so that actionable tickets appear at the top. Sort order: assessed, plan_ready, needs_clarification, then active states (assessing, planning, implementing), then queued, approved, implemented, blocked, dismissed, archived. The `rejected` state is removed from the sort order.

#### Scenario: Assessed tickets at top
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `assessed` and `plan_ready` states appear before tickets in other states

#### Scenario: Same-state sorting by recency
- **WHEN** multiple tickets share the same state
- **THEN** they are sorted by most recently updated first

### Requirement: Clickable issue links
The ticket's issue number SHALL be a clickable link that opens the GitHub issue in a new tab, both in the ticket list and in the detail panel header.

#### Scenario: User clicks issue number in list
- **WHEN** the user clicks the `#<number>` link on a ticket in the list
- **THEN** the GitHub issue page opens in a new browser tab
- **AND** the ticket selection is not triggered

#### Scenario: User clicks issue number in detail panel
- **WHEN** the user clicks the `#<number>` link in the detail panel header
- **THEN** the GitHub issue page opens in a new browser tab

### Requirement: Display assessment summary
The dashboard SHALL store and display the assessment summary for tickets in `assessed` state and beyond. The summary includes detailed findings, implementation steps, and assumptions from the assessment stage.

#### Scenario: Assessment summary shown
- **WHEN** a ticket has a non-empty assessment summary
- **THEN** the detail panel shows a collapsible "Assessment Summary" section with the summary rendered as markdown with constrained heading sizes

### Requirement: Display plan summary
The dashboard SHALL store and display the plan summary for tickets in `plan_ready` state and beyond.

#### Scenario: Plan summary shown
- **WHEN** a ticket has a non-empty plan summary
- **THEN** the detail panel shows a collapsible "Plan Summary" section with the summary rendered as markdown with constrained heading sizes

### Requirement: Display implementation summary
The dashboard SHALL store and display the implementation summary (Claude's output) for tickets in `implemented` state and beyond.

#### Scenario: Implementation summary shown
- **WHEN** a ticket has a non-empty implementation summary
- **THEN** the detail panel shows a collapsible "Implementation Summary" section with the summary rendered as markdown with constrained heading sizes

### Requirement: Display Q&A for tickets needing clarification
The dashboard SHALL display clarification questions and any feedback answers in the detail panel as chat-style bubbles. Questions (from Claudomator) appear as left-aligned gray bubbles; answers (from the user) appear as right-aligned light-blue bubbles. Both use subtle, muted colors.

#### Scenario: Q&A displayed
- **WHEN** a ticket has questions and feedback
- **THEN** the detail panel shows Q&A pairs formatted with markdown styling

### Requirement: Show full details for archived tickets
The dashboard SHALL show the same detail panel content (assessment summary, plan summary, implementation summary, Q&A, description, output log) for archived tickets as for active tickets.

#### Scenario: Archived ticket details visible
- **WHEN** the user selects an archived ticket
- **THEN** all available summaries, Q&A, and logs are displayed in the detail panel

### Requirement: Structured tool-use observability via HTTP hooks
The dashboard SHALL receive structured tool-use events from Claude Code via an HTTP hook endpoint at `POST /api/hooks`. These events provide real-time insight into what Claude is doing (which files it edits, which commands it runs) beyond raw stdout/stderr text.

#### Scenario: Hook endpoint receives PostToolUse events
- **WHEN** Claude Code completes a tool use during a pipeline run
- **THEN** it POSTs a structured event (containing `tool_name`, `tool_input`, `cwd`, `session_id`) to `http://localhost:3000/api/hooks`

#### Scenario: Ticket correlation via worktree path
- **WHEN** the hook endpoint receives an event
- **THEN** it extracts the issue number from the `cwd` field by matching the worktree path pattern `work/worktrees/issue-{N}-{name}/`
- **AND** looks up the corresponding ticket in the database

#### Scenario: Non-automation sessions are ignored
- **WHEN** the hook endpoint receives an event whose `cwd` does not match a worktree pattern
- **THEN** it returns 200 OK and does not create a log entry

#### Scenario: Tool events are formatted as human-readable summaries
- **WHEN** a tool event is received
- **THEN** it is formatted based on `tool_name`:
  - `Edit`/`Write` → `"Edited <file_path>"`
  - `Read` → `"Read <file_path>"`
  - `Bash` → `"Ran: <command>"`
  - `Glob` → `"Searched: <pattern>"`
  - `Grep` → `"Grep: <pattern>"`
  - Other tools → `"<tool_name>"`

#### Scenario: Hook events stored as ticket logs
- **WHEN** a tool event is correlated to a ticket
- **THEN** it is stored as a `ticket_log` entry with `stream: "hook"`

### Requirement: HTTP hook configuration
The project SHALL configure a `PostToolUse` HTTP hook in `.claude/settings.json` pointing at the dashboard endpoint with a short timeout (5s) to avoid slowing down Claude.

#### Scenario: Hook configured in project settings
- **WHEN** Claude Code runs in this project
- **THEN** `.claude/settings.json` contains a `PostToolUse` HTTP hook targeting `http://localhost:3000/api/hooks` with a 5-second timeout

### Requirement: Archive completed tickets
The dashboard SHALL provide an "Archive" button for tickets in `implemented` state. The user MUST confirm before archiving. The confirmation message SHALL state: "Mark this ticket as completed. Continue?" Archiving cleans up any local worktree and branch, then moves the ticket to an `archived` state.

#### Scenario: User archives a completed ticket
- **WHEN** the user clicks "Archive" on a ticket in `implemented` state
- **THEN** a confirmation dialog appears with the message "Mark this ticket as completed. Continue?"
- **AND** on confirmation, the local worktree and branch are cleaned up
- **AND** the ticket state is updated to `archived`
- **AND** a notification is created

#### Scenario: Archived tickets sorted to bottom
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `archived` state appear below all other tickets

### Requirement: Dismiss tickets
The dashboard SHALL provide a "Dismiss" option in the context menu for tickets in any state except `dismissed` and `archived`. Dismissing cleans up any local worktree and branch, then moves the ticket to a `dismissed` state. The user MUST confirm before dismissing. The confirmation message SHALL state: "Clean up the worktree and stop tracking this ticket. Continue?"

#### Scenario: User dismisses a ticket
- **WHEN** the user clicks "Dismiss" in the ticket menu
- **THEN** a confirmation dialog appears with the message "Clean up the worktree and stop tracking this ticket. Continue?"
- **AND** on confirmation, the local worktree and branch are cleaned up
- **AND** the ticket state is updated to `dismissed`
- **AND** a notification is created

#### Scenario: Dismissed tickets sorted to bottom
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `dismissed` state appear below active tickets, alongside archived tickets

#### Scenario: Dismissed tickets shown same as archived
- **WHEN** a dismissed ticket appears in the ticket list
- **THEN** the inline actions, status line, and log panel are all hidden — matching the archived ticket appearance

### Requirement: Retry blocked tickets
The dashboard SHALL provide a "Restart \<Stage\>" button as the primary inline action for tickets in `blocked` state. The button label reflects the inferred stage: "Restart Assess", "Restart Plan", or "Restart Implement". The action opens the InstructDialog for optional instructions, then triggers the appropriate retry. The separate "Retry" button and the Instruct-as-retry pattern are removed.

#### Scenario: User restarts a blocked ticket
- **WHEN** the user clicks "Restart \<Stage\>" on a ticket in `blocked` state
- **THEN** the InstructDialog opens with the stage-specific consequence text
- **AND** on submission, the system infers the correct stage to retry based on existing ticket data
- **AND** the appropriate pipeline stage runs again

#### Scenario: Restart stage inference
- **WHEN** a blocked ticket has a PR URL or implementation summary → "Restart Implement"
- **WHEN** a blocked ticket has a plan summary but no PR URL → "Restart Plan"
- **WHEN** a blocked ticket has neither → "Restart Assess"

### Requirement: Button layout prioritizes forward actions
The dashboard SHALL display forward/happy-path actions as inline buttons and backward/corrective actions in the overflow menu.

#### Scenario: Assessed ticket inline actions
- **WHEN** a ticket is in `assessed` state
- **THEN** inline buttons show: Plan (when applicable), Implement
- **AND** the overflow menu contains: Restart Assess, Reset, Dismiss, Refresh from GitHub

#### Scenario: Plan ready ticket inline actions
- **WHEN** a ticket is in `plan_ready` state
- **THEN** inline buttons show: Review Plan (if PR exists), Implement
- **AND** the overflow menu contains: Restart Plan, Reset, Dismiss, Refresh from GitHub

#### Scenario: Implemented ticket inline actions
- **WHEN** a ticket is in `implemented` state
- **THEN** inline buttons show: Review PR (if PR exists), Instruct, Archive
- **AND** the overflow menu contains: Restart Implement, Reset, Dismiss, Refresh from GitHub

#### Scenario: Blocked ticket inline actions (implementation failure)
- **WHEN** a ticket is in `blocked` state with implementation progress
- **THEN** inline buttons show: Restart \<Stage\>, Instruct
- **AND** the overflow menu contains: Reset, Dismiss, Refresh from GitHub

#### Scenario: Blocked ticket inline actions (non-implementation failure)
- **WHEN** a ticket is in `blocked` state without implementation progress
- **THEN** inline buttons show: Restart \<Stage\>
- **AND** the overflow menu contains: Reset, Dismiss, Refresh from GitHub

### Requirement: Restart tickets
The dashboard SHALL provide a "Reset" option (via menu) for tickets in `assessed`, `needs_clarification`, `plan_ready`, `blocked`, `implemented`, `queued`, or `archived` state. Resetting performs a full cleanup: closes the PR, deletes the remote and local branch, removes the worktree, clears all ticket state (summaries, comment IDs, logs), and resets the ticket to `queued` so the next scan re-assesses it from scratch. The user MUST confirm before resetting. The confirmation message SHALL state: "Close the PR, delete the branch, and re-assess from scratch. Continue?"

#### Scenario: User resets a ticket
- **WHEN** the user clicks "Reset" and confirms
- **THEN** the PR is closed, the remote and local branch are deleted, the worktree is removed
- **AND** all ticket state is cleared (summaries, comment IDs, PR URL, questions, feedback)
- **AND** logs are cleared
- **AND** the ticket is moved back to the "Ready" column on the GitHub Project board
- **AND** the ticket state is reset to `queued`

#### Scenario: Re-assessment after reset
- **WHEN** the next scan runs after a reset
- **THEN** the `queued` ticket is picked up for automatic re-assessment

### Requirement: Closable detail panel
The detail panel on the right side SHALL have a close button (×) that dismisses it and returns to a full-width ticket list.

#### Scenario: User closes detail panel
- **WHEN** the user clicks the × button on the detail panel
- **THEN** the panel is dismissed and the ticket list returns to full width

### Requirement: Maximize ticket from list
The dashboard SHALL provide a maximize button (expand arrows icon) on each ticket card in the list. Maximizing a ticket replaces the ticket list with a full-width view of that ticket card, including its actions, status line, and log panel (auto-expanded with full viewport height). The sidebar detail panel is hidden while a ticket is maximized.

#### Scenario: User maximizes a ticket
- **WHEN** the user clicks the maximize button on a ticket card
- **THEN** the ticket list is hidden and the ticket card is shown full-width
- **AND** the log panel is automatically expanded with increased height

#### Scenario: User minimizes a maximized ticket
- **WHEN** the user clicks the minimize button (collapse arrows icon) on a maximized ticket
- **THEN** the normal ticket list view is restored

### Requirement: Filter tickets by status
The dashboard SHALL provide a popover filter (using Radix UI Popover) next to the project header that allows the user to show/hide tickets by state. Each state is listed with a colored dot, label, and checkmark for visible states. The filter selection is persisted to localStorage. Dismissed and archived tickets are hidden by default.

#### Scenario: User opens filter popover
- **WHEN** the user clicks the "Filter" button
- **THEN** a popover opens listing all ticket states with toggles

#### Scenario: User hides a status
- **WHEN** the user clicks a status in the filter popover
- **THEN** tickets with that status are hidden from the list
- **AND** the selection is saved to localStorage

#### Scenario: Filter persists across reloads
- **WHEN** the user reloads the page
- **THEN** the previously selected filter is applied

#### Scenario: Default filter
- **WHEN** the user visits the dashboard for the first time
- **THEN** dismissed and archived tickets are hidden by default

### Requirement: Display ticket title and description in detail panel
The detail panel SHALL show the ticket title inline at the top of the content area. Below the title, the description (GitHub issue body) is shown in a collapsible "Description" section (open by default) rendered as markdown with constrained heading sizes. When a PR URL exists, it is shown between the title and description with a status badge ("Planned" in purple or "Implemented" in emerald) and a bold gray link. The "Implemented" badge is determined by the ticket state (`implemented` or `archived`), not by the presence of an implementation summary.

#### Scenario: Ticket with description
- **WHEN** the user selects a ticket that has a description
- **THEN** the detail panel shows the description in a collapsible section (open by default) rendered as markdown

#### Scenario: Ticket without description
- **WHEN** the user selects a ticket with no description
- **THEN** the description section is not shown

#### Scenario: Ticket with PR URL
- **WHEN** a ticket has a PR URL
- **THEN** a badge is shown: "Implemented" if the ticket state is `implemented` or `archived`, otherwise "Planned"

### Requirement: Surface project board move failures
The dashboard SHALL surface failures when moving tickets on the GitHub Project board as notifications, rather than silently logging to console.

#### Scenario: Board move fails during planning
- **WHEN** moving a ticket to "In Progress" fails during planning start
- **THEN** a warning notification is created for that ticket

#### Scenario: Board move fails during implementation
- **WHEN** moving a ticket to "In Progress" fails during implementation start
- **THEN** a warning notification is created for that ticket

### Requirement: Start and stop scripts read dashboard port from config
The `start.sh` and `stop.sh` scripts SHALL read the `dashboard.port` value from `config.yaml` and use it instead of hardcoding port 3000. If `config.yaml` is missing or does not contain a `port:` value, the scripts SHALL default to port 3000.

#### Scenario: start.sh uses configured port
- **WHEN** `config.yaml` contains `dashboard.port: 4000`
- **THEN** `start.sh` starts the Next.js dev server on port 4000 via `--port`
- **AND** the startup message displays `http://localhost:4000`

#### Scenario: stop.sh uses configured port for fallback kill
- **WHEN** `config.yaml` contains `dashboard.port: 4000`
- **THEN** `stop.sh` uses `lsof -ti :4000` for its fallback process kill
- **AND** the echo message references port 4000

#### Scenario: Default port when config is missing
- **WHEN** `config.yaml` does not exist
- **THEN** both scripts default to port 3000

#### Scenario: Default port when value is empty
- **WHEN** `config.yaml` exists but does not contain a `port:` line
- **THEN** both scripts default to port 3000

### Requirement: Display complexity recommendation
The dashboard SHALL display the ticket's complexity classification on assessed tickets. The recommended action ("Plan" or "Implement") SHALL be visually emphasized based on the complexity value. When complexity is `"simple"`, the "Implement" button is visually emphasized. When complexity is `"complex"`, the "Plan" button is visually emphasized.

#### Scenario: Simple ticket highlights Implement button
- **WHEN** an assessed ticket has `complexity: "simple"`
- **THEN** the "Implement" button is visually emphasized as the recommended action

#### Scenario: Complex ticket highlights Plan button
- **WHEN** an assessed ticket has `complexity: "complex"`
- **THEN** the "Plan" button is visually emphasized as the recommended action

#### Scenario: No complexity value shows both equally
- **WHEN** an assessed ticket has no complexity value (legacy ticket)
- **THEN** both buttons are shown without emphasis on either

### Requirement: Display complexity badge
The dashboard SHALL display a complexity badge on assessed tickets showing "Simple" or "Complex" to inform the user's decision.

#### Scenario: Simple badge shown
- **WHEN** an assessed ticket has `complexity: "simple"`
- **THEN** a "Simple" badge is displayed on the ticket card

#### Scenario: Complex badge shown
- **WHEN** an assessed ticket has `complexity: "complex"`
- **THEN** a "Complex" badge is displayed on the ticket card

### Requirement: Display flow indicator
The dashboard SHALL display a flow indicator on assessed tickets showing which pipeline flow is active or recommended, replacing the current complexity-only badge. The indicator shows "Direct" or "OpenSpec" as the primary label with complexity as secondary context.

#### Scenario: Direct flow indicator for simple ticket
- **WHEN** a ticket has `complexity = "simple"` and `openspec_available = false`
- **THEN** the flow indicator shows "Direct" with "Simple" as secondary context

#### Scenario: Direct flow indicator with OpenSpec available
- **WHEN** a ticket has `complexity = "simple"` and `openspec_available = true`
- **THEN** the flow indicator shows "Direct" as recommended with "Simple" as secondary context

#### Scenario: OpenSpec flow indicator for complex ticket
- **WHEN** a ticket has `complexity = "complex"` and `openspec_available = true`
- **THEN** the flow indicator shows "OpenSpec" as recommended with "Complex" as secondary context

#### Scenario: Direct flow indicator for complex non-OpenSpec ticket
- **WHEN** a ticket has `complexity = "complex"` and `openspec_available = false`
- **THEN** the flow indicator shows "Direct" as recommended with "Complex" as secondary context
- **AND** clicking "Plan" shows an opt-in provisioning confirm dialog (see "Opt-in provisioning confirm dialog" requirement)

### Requirement: Opt-in provisioning confirm dialog
The dashboard SHALL show a confirmation dialog when a user clicks "Plan" on a ticket where `openspec_available = false`. The dialog explains that OpenSpec skills will be provisioned into the worktree for planning purposes only and won't be committed to the repo.

#### Scenario: User confirms provisioning
- **WHEN** the user clicks "Plan" on a ticket with `openspec_available = false`
- **AND** the confirm dialog appears
- **AND** the user clicks "OK"
- **THEN** the planning pipeline is triggered with a flag indicating provisioning is needed

#### Scenario: User cancels provisioning
- **WHEN** the user clicks "Plan" on a ticket with `openspec_available = false`
- **AND** the confirm dialog appears
- **AND** the user clicks "Cancel"
- **THEN** no action is taken and the ticket remains in `assessed` state

### Requirement: Simplified ticket menu
The dashboard SHALL provide a context menu (three-dot icon) with corrective, administrative, and stage-restart actions. The menu items SHALL include Restart \<Stage\> (where applicable), Reset (full wipe back to queued), Dismiss, and Refresh from GitHub. The "Restart" label is renamed to "Reset" to distinguish it from "Restart \<Stage\>".

#### Scenario: Menu for assessed ticket
- **WHEN** the user opens the menu on an `assessed` ticket
- **THEN** the menu shows: Restart Assess, Reset, Dismiss, Refresh from GitHub

#### Scenario: Menu for plan_ready ticket
- **WHEN** the user opens the menu on a `plan_ready` ticket
- **THEN** the menu shows: Restart Plan, Reset, Dismiss, Refresh from GitHub

#### Scenario: Menu for implemented ticket
- **WHEN** the user opens the menu on an `implemented` ticket
- **THEN** the menu shows: Restart Implement, Reset, Dismiss, Refresh from GitHub

#### Scenario: Menu for blocked ticket
- **WHEN** the user opens the menu on a `blocked` ticket
- **THEN** the menu shows: Restart \<Stage\> (matching failed stage), Reset, Dismiss, Refresh from GitHub

#### Scenario: Menu for needs_clarification ticket
- **WHEN** the user opens the menu on a `needs_clarification` ticket
- **THEN** the menu shows: Reset, Dismiss, Refresh from GitHub

#### Scenario: Menu for archived ticket
- **WHEN** the user opens the menu on an `archived` ticket
- **THEN** the menu shows: Reset, Refresh from GitHub

### Requirement: start.sh PID file tracks the actual Next.js process
The `start.sh` script SHALL launch `npx next dev` without piping through intermediate commands, so that `$!` captures the PID of the actual Next.js process. The PID file SHALL contain the PID of the `npx next dev` process, not a downstream filter process.

#### Scenario: PID file contains Next.js process PID
- **WHEN** `start.sh` launches the dashboard
- **THEN** the PID written to `.dashboard.pid` is the PID of the `npx next dev` process
- **AND** `stop.sh` can terminate the Next.js server by killing this PID

#### Scenario: No orphan processes after stop
- **WHEN** `stop.sh` is run after `start.sh`
- **THEN** no Next.js or node processes remain running on the dashboard port

### Requirement: Prevent concurrent local and Docker dashboard
The pipeline SHALL prevent running the dashboard both locally (via `start.sh`) and in Docker (via `docker compose`) simultaneously. A lock file at `data/.dashboard.lock` SHALL be used to coordinate between the two deployment modes.

#### Scenario: Local start blocked by running Docker instance
- **WHEN** `start.sh` runs and `data/.dashboard.lock` exists with content `docker`
- **THEN** `start.sh` SHALL exit with an error message indicating the dashboard is already running via Docker

#### Scenario: Docker start blocked by running local instance
- **WHEN** `entrypoint.sh` runs and `data/.dashboard.lock` exists with content `local`
- **THEN** `entrypoint.sh` SHALL exit with an error message indicating the dashboard is already running locally

#### Scenario: Lock file created on start
- **WHEN** `start.sh` starts the dashboard successfully
- **THEN** it SHALL write `local` to `data/.dashboard.lock`

#### Scenario: Docker lock file created on start
- **WHEN** `entrypoint.sh` starts the dashboard successfully
- **THEN** it SHALL write `docker` to `data/.dashboard.lock`

#### Scenario: Lock file cleaned up on stop
- **WHEN** `stop.sh` runs
- **THEN** `data/.dashboard.lock` SHALL be removed

#### Scenario: Docker lock file cleaned up on exit
- **WHEN** the Docker container stops (EXIT, TERM, or INT signal)
- **THEN** `data/.dashboard.lock` SHALL be removed via a trap handler

### Requirement: Database initialization
The dashboard database initialization in `getDb()` SHALL replace all inline `ALTER TABLE` migration code and state-migration `UPDATE` statements with a single Drizzle `migrate()` call. The `CREATE TABLE IF NOT EXISTS` statements SHALL be removed from `db.ts` as they are now handled by the baseline migration. WAL mode and foreign key pragmas SHALL remain.

#### Scenario: Database initialized via Drizzle migrations
- **WHEN** `getDb()` is called for the first time
- **THEN** the SQLite database is opened with WAL mode and foreign keys enabled
- **AND** `migrate()` is called to apply any pending migrations
- **AND** no inline `ALTER TABLE` or `CREATE TABLE` statements are executed in `db.ts`

#### Scenario: All queries use Drizzle ORM
- **WHEN** any query function (getAllTickets, getTicketById, upsertTicket, etc.) is called
- **THEN** it uses the Drizzle ORM type-safe query builder for data access
- **AND** no raw SQL with `prepare()` or `exec()` is used

