## REMOVED Requirements

### Requirement: Reject tickets
**Reason**: The "Reject" action is redundant with "Dismiss". Assessment-driven rejections now land in `assessed` state instead of a separate `rejected` state, and the user can Dismiss to stop tracking.
**Migration**: Remove `/api/reject` route. Remove "Reject" from menu items. Remove `rejected` from `STATE_BADGES` and `STATE_SORT_ORDER`.

### Requirement: Re-assess implemented tickets
**Reason**: Folded into the Instruct action. Users instruct on an `assessed` or `implemented` ticket to trigger re-assessment with guidance.
**Migration**: Remove "Re-assess" menu item from all states.

### Requirement: Re-implement completed tickets
**Reason**: Folded into the Instruct action. Users instruct on an `implemented` ticket to trigger re-implementation with guidance.
**Migration**: Remove "Re-implement" menu item.

### Requirement: Provide feedback on implemented tickets
**Reason**: Replaced by the Instruct action which provides a clearer mental model — the user gives instructions and Claude re-runs the current phase.
**Migration**: Remove "Provide Feedback" from menu and inline buttons. Replace with "Instruct" button.

## MODIFIED Requirements

### Requirement: Re-assess tickets needing clarification
The dashboard SHALL provide an "Answer Questions" button for tickets in `needs_clarification` state. Clicking it opens a dialog with a question carousel guiding the user through each clarification question. On submission, answers are stored and the ticket is re-assessed with the new context.

#### Scenario: User answers clarification questions
- **WHEN** the user clicks "Answer Questions" on a ticket in `needs_clarification` state
- **THEN** a dialog opens guiding the user through each question one by one
- **AND** on submission, feedback is stored and the ticket is re-assessed with the new context

### Requirement: Sync with GitHub
The dashboard SHALL provide a "Refresh from GitHub" menu option for tickets in most states. Refreshing re-fetches the issue title and body from GitHub and updates the local ticket record.

#### Scenario: User refreshes a ticket from GitHub
- **WHEN** the user clicks "Refresh from GitHub" in the ticket menu
- **THEN** the latest issue title and body are fetched from GitHub and stored locally

### Requirement: Display ticket pipeline state
The dashboard SHALL display all tracked tickets with their current state (queued, assessing, assessed, needs_clarification, planning, plan_ready, implementing, implemented, blocked, dismissed, archived) and relevant details. The `rejected` state is removed from the state machine.

#### Scenario: Dashboard shows all tickets
- **WHEN** the user opens the dashboard
- **THEN** they see a list of all tracked tickets with their issue number, title, current state, and timestamp of last update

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

### Requirement: Restart tickets
The dashboard SHALL provide a "Restart" option (via menu) for tickets in `plan_ready`, `blocked`, `implemented`, `queued`, or `archived` state. Restarting performs a full cleanup: closes the PR, deletes the remote and local branch, removes the worktree, clears all ticket state (summaries, comment IDs, logs), and resets the ticket to `queued` so the next scan re-assesses it from scratch. The user MUST confirm before restarting. The confirmation message SHALL state: "Close the PR, delete the branch, and re-assess from scratch. Continue?"

#### Scenario: User restarts a ticket
- **WHEN** the user clicks "Restart" and confirms
- **THEN** the PR is closed, the remote and local branch are deleted, the worktree is removed
- **AND** all ticket state is cleared (summaries, comment IDs, PR URL, questions, feedback)
- **AND** logs are cleared
- **AND** the ticket state is reset to `queued`

#### Scenario: Re-assessment after restart
- **WHEN** the next scan runs after a restart
- **THEN** the `queued` ticket is picked up for automatic re-assessment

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

### Requirement: Ticket list sorted by actionable state
The dashboard SHALL sort tickets so that actionable tickets appear at the top. Sort order: assessed, plan_ready, needs_clarification, then active states (assessing, planning, implementing), then queued, approved, implemented, blocked, dismissed, archived. The `rejected` state is removed from the sort order.

#### Scenario: Assessed tickets at top
- **WHEN** the dashboard displays tickets
- **THEN** tickets in `assessed` and `plan_ready` states appear before tickets in other states

#### Scenario: Same-state sorting by recency
- **WHEN** multiple tickets share the same state
- **THEN** they are sorted by most recently updated first

## ADDED Requirements

### Requirement: Simplified ticket menu
The dashboard SHALL provide a context menu (three-dot icon) with only corrective and administrative actions. The menu items SHALL be consistent across non-terminal states: Restart (where applicable), Dismiss, and Refresh from GitHub. "Provide Feedback", "Re-assess", "Re-implement", and "Reject" are removed from the menu.

#### Scenario: Menu for assessed ticket
- **WHEN** the user opens the menu on an `assessed` ticket
- **THEN** the menu shows: Restart, Dismiss, Refresh from GitHub

#### Scenario: Menu for plan_ready ticket
- **WHEN** the user opens the menu on a `plan_ready` ticket
- **THEN** the menu shows: Restart, Dismiss, Refresh from GitHub

#### Scenario: Menu for implemented ticket
- **WHEN** the user opens the menu on an `implemented` ticket
- **THEN** the menu shows: Restart, Dismiss, Refresh from GitHub

#### Scenario: Menu for blocked ticket
- **WHEN** the user opens the menu on a `blocked` ticket
- **THEN** the menu shows: Restart, Dismiss, Refresh from GitHub

#### Scenario: Menu for needs_clarification ticket
- **WHEN** the user opens the menu on a `needs_clarification` ticket
- **THEN** the menu shows: Restart, Dismiss, Refresh from GitHub

#### Scenario: Menu for archived ticket
- **WHEN** the user opens the menu on an `archived` ticket
- **THEN** the menu shows: Restart, Refresh from GitHub
