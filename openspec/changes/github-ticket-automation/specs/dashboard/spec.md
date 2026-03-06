## ADDED Requirements

### Requirement: Import tickets from GitHub without processing
The dashboard SHALL provide an "Import Tickets" button that fetches all tickets from the configured GitHub Project board's "Ready" column and adds them to the dashboard in a `queued` state. No assessment, planning, or other processing SHALL occur during import.

#### Scenario: User imports tickets
- **WHEN** the user clicks "Import Tickets"
- **THEN** all issues from the "Ready" column are added to the dashboard with state `queued`
- **AND** already-imported tickets are skipped

#### Scenario: Add single ticket
- **WHEN** the user enters an issue number and clicks "Add Ticket"
- **THEN** that single issue is fetched from the "Ready" column and added with state `queued`
- **AND** no processing is triggered

### Requirement: Display ticket pipeline state
The dashboard SHALL display all tracked tickets with their current state (queued, planning, needs_clarification, plan_ready, implementing, pr_created, blocked, rejected) and relevant details.

#### Scenario: Dashboard shows all tickets
- **WHEN** the user opens the dashboard
- **THEN** they see a list of all tracked tickets with their issue number, title, current state, and timestamp of last update

### Requirement: Manual approval before processing
The dashboard SHALL require explicit user action to start processing a ticket. A "Start" button SHALL be shown on tickets in the `queued` state. No automated processing SHALL occur without user initiation.

#### Scenario: User starts planning for a queued ticket
- **WHEN** the user clicks "Start" on a ticket in `queued` state
- **THEN** the ticket state changes to `planning` and the planning pipeline is triggered

#### Scenario: Queued ticket is not processed automatically
- **WHEN** a ticket is imported with state `queued`
- **THEN** it remains in `queued` state until the user explicitly clicks "Start"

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
- **WHEN** a ticket is in a non-active state (pr_created, blocked, etc.) but has logs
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
The dashboard SHALL store and display the implementation summary (Claude's output) for tickets in `pr_created` state.

#### Scenario: Implementation summary shown
- **WHEN** a ticket reaches `pr_created` state
- **THEN** the detail panel shows an "Implementation Summary" section with Claude's output from the implementation run
