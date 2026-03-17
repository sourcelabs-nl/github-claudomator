## MODIFIED Requirements

### Requirement: Refresh tickets from GitHub with auto-assessment and auto-archive
The dashboard SHALL provide an icon-only refresh button (with tooltip "Import issues from GitHub") that fetches all tickets from the configured GitHub Project board's "Ready" column, adds new tickets in a `ready` state WITHOUT auto-assessment, updates existing ticket titles and descriptions, and manages ticket availability. The button icon SHALL animate (spin) while a scan is in progress.

#### Scenario: User refreshes tickets
- **WHEN** the user clicks the refresh button
- **THEN** all issues from the "Ready" column are added to the dashboard with state `ready`
- **AND** already-imported tickets have their title and description updated from GitHub
- **AND** no auto-assessment is triggered

#### Scenario: Ready tickets that disappeared are marked unavailable
- **WHEN** the user clicks "Refresh"
- **THEN** tickets in `ready` state that are no longer in the Ready column transition to `unavailable`
- **AND** a notification is created for each unavailable ticket

### Requirement: Display ticket pipeline state
The dashboard SHALL display all tracked tickets with their current state (ready, assessing, assessed, needs_clarification, planning, plan_ready, implementing, implemented, blocked, dismissed, archived, unavailable) and relevant details.

#### Scenario: Dashboard shows all tickets
- **WHEN** the user opens the dashboard
- **THEN** they see a list of all tracked tickets with their issue number, title, current state, and timestamp of last update

### Requirement: Claim button for ready tickets
The dashboard SHALL display a [Claim] button as the primary inline action for tickets in `ready` state. Clicking [Claim] triggers the distributed claim protocol via `POST /api/claim`.

#### Scenario: Claim button shown for ready tickets
- **WHEN** a ticket is in `ready` state
- **THEN** a [Claim] button is shown as the primary inline action

#### Scenario: Claim succeeds
- **WHEN** the user clicks [Claim] and the claim protocol succeeds
- **THEN** the ticket transitions through `claimed` to `assessing` with a loading indicator

#### Scenario: Claim fails with conflict
- **WHEN** the user clicks [Claim] and another instance already claimed the ticket
- **THEN** the ticket is marked `unavailable` and a notification explains the conflict

### Requirement: Greyed-out display for unavailable tickets
The dashboard SHALL display tickets in `unavailable` state with a greyed-out appearance and a "Taken" label. No action buttons are shown.

#### Scenario: Unavailable ticket appearance
- **WHEN** a ticket is in `unavailable` state
- **THEN** it appears greyed out with a "Taken" label
- **AND** no inline action buttons are shown

#### Scenario: Unavailable tickets sorted to bottom
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `unavailable` state appear below active tickets, alongside dismissed and archived tickets

### Requirement: Ticket list sorted by actionable state
The dashboard SHALL sort tickets so that actionable tickets appear at the top. Sort order: assessed, plan_ready, needs_clarification, ready, then active states (assessing, planning, implementing), then queued, approved, implemented, blocked, dismissed, unavailable, archived.

#### Scenario: Ready tickets after needs_clarification
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `ready` state appear after `needs_clarification` but before active processing states

#### Scenario: Unavailable tickets near bottom
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `unavailable` state appear near the bottom, before archived

### Requirement: Filter tickets by status
The dashboard SHALL provide a popover filter (using Radix UI Popover) next to the project header that allows the user to show/hide tickets by state. Each state is listed with a colored dot, label, and checkmark for visible states. The filter selection is persisted to localStorage. Dismissed, archived, and unavailable tickets are hidden by default.

#### Scenario: Default filter
- **WHEN** the user visits the dashboard for the first time
- **THEN** dismissed, archived, and unavailable tickets are hidden by default

## ADDED Requirements

### Requirement: Display instance identity in header
The dashboard SHALL display the configured `instance_id` in the header area so users can identify which Claudomator instance they are viewing.

#### Scenario: Instance ID shown in header
- **WHEN** the dashboard loads
- **THEN** the configured `instance_id` is visible in the header area

### Requirement: Dismiss option for ready and unavailable tickets
The dashboard SHALL provide a "Dismiss" option in the context menu for tickets in `ready` and `unavailable` states.

#### Scenario: Dismiss a ready ticket
- **WHEN** the user clicks "Dismiss" on a `ready` ticket
- **THEN** a confirmation dialog appears
- **AND** on confirmation, the ticket transitions to `dismissed`
