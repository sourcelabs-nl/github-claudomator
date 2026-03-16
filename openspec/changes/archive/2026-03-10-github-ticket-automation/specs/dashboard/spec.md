## ADDED Requirements

### Requirement: Refresh tickets from GitHub with auto-assessment and auto-archive
The dashboard SHALL provide a "Refresh" button that fetches all tickets from the configured GitHub Project board's "Ready" column, adds new tickets in a `queued` state with auto-assessment, and auto-archives pre-work tickets that are no longer in the Ready column.

#### Scenario: User refreshes tickets
- **WHEN** the user clicks "Refresh"
- **THEN** all issues from the "Ready" column are added to the dashboard with state `queued`
- **AND** already-imported tickets are skipped
- **AND** each new ticket is automatically assessed sequentially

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

#### Scenario: Add single ticket
- **WHEN** the user enters an issue number and clicks "Add Ticket"
- **THEN** that single issue is fetched from the "Ready" column and added with state `queued`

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
The dashboard SHALL display all tracked tickets with their current state (queued, assessing, assessed, needs_clarification, planning, plan_ready, implementing, implemented, blocked, rejected) and relevant details.

#### Scenario: Dashboard shows all tickets
- **WHEN** the user opens the dashboard
- **THEN** they see a list of all tracked tickets with their issue number, title, current state, and timestamp of last update

### Requirement: Manual approval before planning
The dashboard SHALL require explicit user action to start planning. A "Start" button SHALL be shown on tickets in the `assessed` state. Planning does not begin until the user clicks "Start".

#### Scenario: User starts planning for an assessed ticket
- **WHEN** the user clicks "Start" on a ticket in `assessed` state
- **THEN** the ticket state changes to `planning` and the planning pipeline is triggered

#### Scenario: Assessed ticket is not planned automatically
- **WHEN** a ticket reaches `assessed` state after auto-assessment
- **THEN** it remains in `assessed` state until the user explicitly clicks "Start"

### Requirement: Review plan via draft PR
The dashboard SHALL show a "Review Plan PR" link for tickets in `plan_ready` state, pointing to the draft PR on GitHub that contains the OpenSpec artifacts.

#### Scenario: User reviews a plan
- **WHEN** a ticket reaches `plan_ready` state
- **THEN** the dashboard shows a "Review Plan PR" link to the draft PR containing the OpenSpec artifacts

### Requirement: Trigger implementation after plan review
The dashboard SHALL provide an "Implement" button for tickets in `plan_ready` state. Clicking it triggers the implementation pipeline.

#### Scenario: User triggers implementation
- **WHEN** the user clicks "Implement" on a ticket in `plan_ready` state
- **THEN** the implementation pipeline runs in the ticket's worktree and the PR is marked as ready for review

### Requirement: Reject tickets
The dashboard SHALL provide a "Reject" button for tickets in `plan_ready` state.

#### Scenario: User rejects a plan
- **WHEN** the user clicks "Reject" on a ticket in `plan_ready` state
- **THEN** the ticket state is updated to `rejected`

### Requirement: Re-assess tickets needing clarification
The dashboard SHALL provide a "Re-assess" button for tickets in `needs_clarification` state.

#### Scenario: User triggers re-assessment
- **WHEN** the user clicks "Re-assess" on a ticket in `needs_clarification` state
- **THEN** the assessment runs again including any new comments on the GitHub issue
- **AND** on success, the ticket transitions to `assessed` (not directly to planning)

### Requirement: Reset dashboard
The dashboard SHALL provide a "Reset" button that clears all tickets and notifications from the database.

#### Scenario: User resets the dashboard
- **WHEN** the user clicks "Reset" and confirms
- **THEN** all tickets, notifications, and ticket logs are deleted from the database

### Requirement: Display notifications
The dashboard SHALL display a notification feed showing recent pipeline events.

#### Scenario: New notification appears
- **WHEN** a pipeline stage completes for a ticket
- **THEN** a notification entry appears in the feed with the ticket number, event type, and timestamp

### Requirement: Auto-refresh dashboard state
The dashboard SHALL poll for updated ticket and notification data every 5 seconds.

#### Scenario: Dashboard reflects latest state
- **WHEN** a ticket's state changes via the API
- **THEN** the dashboard reflects the change within 5 seconds without manual page refresh

### Requirement: Per-ticket inline log panel
The dashboard SHALL display a collapsible log panel directly below each ticket that has log output. The panel streams stdout/stderr from the running pipeline script in near real-time. Logs are lazy-loaded — only fetched from the API when the panel is expanded.

#### Scenario: Log panel appears for tickets with logs
- **WHEN** a ticket has log entries in the database
- **THEN** a collapsible log panel toggle appears below that ticket

#### Scenario: Log panel auto-expands for active tickets
- **WHEN** a ticket is in an active state (planning, implementing, assessing)
- **THEN** the log panel is expanded by default

#### Scenario: Log panel starts collapsed for completed tickets
- **WHEN** a ticket is in a non-active state (implemented, blocked, etc.) but has logs
- **THEN** the log panel is collapsed by default

#### Scenario: Log panel is collapsible
- **WHEN** the user clicks the toggle on the log panel
- **THEN** the panel collapses or expands

#### Scenario: Logs are lazy-loaded
- **WHEN** the user expands a collapsed log panel
- **THEN** the logs are fetched from the API at that point, not on page load

#### Scenario: Log panel shows live indicator
- **WHEN** a ticket is in an active state (planning, implementing, assessing)
- **THEN** the log panel shows a "live" indicator

#### Scenario: stderr is visually distinct
- **WHEN** the log contains stderr output
- **THEN** stderr lines are displayed in a different color (yellow)

#### Scenario: Log panel has fixed height
- **WHEN** the log panel is expanded
- **THEN** it has a fixed height with internal scrolling, without causing the page to scroll

#### Scenario: Log panel auto-scrolls internally
- **WHEN** new log output arrives while the panel is expanded
- **THEN** the log container scrolls internally to show the latest output without scrolling the page

### Requirement: Ticket list sorted by actionable state
The dashboard SHALL sort tickets so that actionable tickets (requiring user input) appear at the top. Sort order: assessed, plan_ready, needs_clarification, then active states (assessing, planning, implementing), then terminal states (queued, approved, implemented, blocked, rejected). Within the same state, newer tickets appear first.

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

### Requirement: Display implementation summary
The dashboard SHALL store and display the implementation summary (Claude's output) for tickets in `implemented` state.

#### Scenario: Implementation summary shown
- **WHEN** a ticket reaches `implemented` state
- **THEN** the detail panel shows an "Implementation Summary" section with Claude's output from the implementation run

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

#### Scenario: Hook events visually distinct in log panel
- **WHEN** hook log entries are displayed in the log panel
- **THEN** they appear in cyan to differentiate from stdout (default) and stderr (yellow)
- **AND** they appear inline with text logs in chronological order

### Requirement: HTTP hook configuration
The project SHALL configure a `PostToolUse` HTTP hook in `.claude/settings.json` pointing at the dashboard endpoint with a short timeout (5s) to avoid slowing down Claude.

#### Scenario: Hook configured in project settings
- **WHEN** Claude Code runs in this project
- **THEN** `.claude/settings.json` contains a `PostToolUse` HTTP hook targeting `http://localhost:3000/api/hooks` with a 5-second timeout

### Requirement: Archive completed tickets
The dashboard SHALL provide an "Archive" button for tickets in `implemented` state. Archiving moves the ticket to an `archived` state, indicating the work is done and the PR has been merged.

#### Scenario: User archives a completed ticket
- **WHEN** the user clicks "Archive" on a ticket in `implemented` state
- **THEN** the ticket state is updated to `archived`
- **AND** a notification is created

#### Scenario: Archived tickets sorted to bottom
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `archived` state appear below all other tickets

### Requirement: Retry blocked tickets
The dashboard SHALL provide a "Retry" button for tickets in `blocked` state. Retrying re-triggers the implementation pipeline.

#### Scenario: User retries a blocked ticket
- **WHEN** the user clicks "Retry" on a ticket in `blocked` state
- **THEN** the ticket state is reset to `implementing`, logs are cleared, and the implementation pipeline runs again

### Requirement: Re-implement completed tickets
The dashboard SHALL provide a "Re-implement" option (via menu) for tickets in `implemented` state. This re-triggers the implementation pipeline without requiring a full restart.

#### Scenario: User re-implements a completed ticket
- **WHEN** the user clicks "Re-implement" on a ticket in `implemented` state
- **THEN** the ticket state is reset to `implementing` and the implementation pipeline runs again

### Requirement: Restart tickets
The dashboard SHALL provide a "Restart" option (via menu) for tickets in `plan_ready`, `blocked`, or `implemented` state. Restarting cleans up the local worktree and branch, and resets the ticket to `assessed` state so planning can start fresh. The user MUST confirm before restarting.

#### Scenario: User restarts a ticket
- **WHEN** the user clicks "Restart" and confirms
- **THEN** the local worktree and branch are deleted
- **AND** the ticket state is reset to `assessed`
- **AND** logs are cleared

#### Scenario: Remote branch warning on restart
- **WHEN** the remote branch still exists after restart cleanup
- **THEN** the user is warned to delete the remote branch manually on GitHub

#### Scenario: Remote branch never deleted automatically
- **WHEN** a ticket is restarted
- **THEN** the system MUST NOT delete the remote branch — this is always a manual user action

### Requirement: Closable detail panel
The detail panel on the right side SHALL have a close button (×) that dismisses it and returns to a full-width ticket list.

#### Scenario: User closes detail panel
- **WHEN** the user clicks the × button on the detail panel
- **THEN** the panel is dismissed and the ticket list returns to full width

### Requirement: Display ticket description
The detail panel SHALL show the ticket's description (GitHub issue body) when available, displayed below the title in a scrollable container.

#### Scenario: Ticket with description
- **WHEN** the user selects a ticket that has a description
- **THEN** the detail panel shows the description below the title

#### Scenario: Ticket without description
- **WHEN** the user selects a ticket with no description
- **THEN** the description section is not shown

### Requirement: Surface project board move failures
The dashboard SHALL surface failures when moving tickets on the GitHub Project board as notifications, rather than silently logging to console.

#### Scenario: Board move fails during planning
- **WHEN** moving a ticket to "In Progress" fails during planning start
- **THEN** a warning notification is created for that ticket

#### Scenario: Board move fails during implementation
- **WHEN** moving a ticket to "In Progress" fails during implementation start
- **THEN** a warning notification is created for that ticket
