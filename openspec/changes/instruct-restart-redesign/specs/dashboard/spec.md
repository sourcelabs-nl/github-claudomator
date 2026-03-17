## MODIFIED Requirements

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
