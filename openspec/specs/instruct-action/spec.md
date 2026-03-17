# instruct-action Specification

## Purpose
TBD - created by archiving change simplify-actions-and-buttons. Update Purpose after archive.
## Requirements
### Requirement: Instruct button on completion and blocked states
The dashboard SHALL display an "Instruct" inline button on tickets in `implemented` state and on `blocked` tickets that have implementation progress (`pr_url` or `implementation_summary`). The Instruct button triggers an in-place instruction on the existing worktree via `/api/instruct`. Separate "Restart \<Stage\>" items SHALL appear in the overflow menu for `assessed`, `plan_ready`, `implemented`, and `blocked` states, triggering a stage restart with instructions via `/api/reassess` or `/api/retry`.

#### Scenario: Instruct button visible on implemented ticket
- **WHEN** a ticket is in `implemented` state
- **THEN** an "Instruct" button is displayed inline alongside Review PR and Archive buttons

#### Scenario: Instruct button visible on blocked ticket with implementation progress
- **WHEN** a ticket is in `blocked` state
- **AND** the ticket has a `pr_url` or `implementation_summary`
- **THEN** an "Instruct" button is displayed inline alongside the Restart \<Stage\> button

#### Scenario: Instruct button NOT visible on blocked ticket without implementation progress
- **WHEN** a ticket is in `blocked` state
- **AND** the ticket has no `pr_url` and no `implementation_summary`
- **THEN** no "Instruct" button is displayed

#### Scenario: Instruct button NOT visible on assessed or plan_ready tickets
- **WHEN** a ticket is in `assessed` or `plan_ready` state
- **THEN** no "Instruct" button is displayed inline

#### Scenario: Restart stage items in overflow menu
- **WHEN** a ticket is in `assessed` state
- **THEN** the overflow menu contains "Restart Assess"
- **WHEN** a ticket is in `plan_ready` state
- **THEN** the overflow menu contains "Restart Plan"
- **WHEN** a ticket is in `implemented` state
- **THEN** the overflow menu contains "Restart Implement"
- **WHEN** a ticket is in `blocked` state
- **THEN** the overflow menu contains "Restart \<Stage\>" matching the failed stage

### Requirement: InstructDialog with clear consequence
The InstructDialog SHALL display a textarea for user instructions and a "Claude will:" line explaining the action. For the in-place Instruct action, the consequence reads "run this instruction on the current PR". For Restart \<Stage\> actions, the consequence reads "discard current work and re-\<stage\> from scratch". The instructions field is required — the submit button is disabled when empty.

#### Scenario: InstructDialog for in-place instruct on implemented ticket
- **WHEN** the user opens the InstructDialog via the inline Instruct button
- **THEN** the dialog title shows "Instruct Claude — #\<number\>"
- **AND** the consequence shows "Claude will: run this instruction on the current PR"

#### Scenario: InstructDialog for in-place instruct on blocked ticket
- **WHEN** the user opens the InstructDialog via the inline Instruct button on a blocked ticket
- **THEN** the consequence shows "Claude will: run this instruction on the current worktree"

#### Scenario: InstructDialog for Restart Assess
- **WHEN** the user opens the InstructDialog via "Restart Assess" in the overflow menu
- **THEN** the dialog title shows "Restart Assess — #\<number\>"
- **AND** the consequence shows "Claude will: discard current assessment and re-assess from scratch"

#### Scenario: InstructDialog for Restart Plan
- **WHEN** the user opens the InstructDialog via "Restart Plan" in the overflow menu
- **THEN** the dialog title shows "Restart Plan — #\<number\>"
- **AND** the consequence shows "Claude will: discard current plan and re-plan from scratch"

#### Scenario: InstructDialog for Restart Implement
- **WHEN** the user opens the InstructDialog via "Restart Implement" in the overflow menu
- **THEN** the dialog title shows "Restart Implement — #\<number\>"
- **AND** the consequence shows "Claude will: discard current PR and re-implement from scratch"

#### Scenario: Submit disabled when instructions empty
- **WHEN** the instructions textarea is empty
- **THEN** the "Run" submit button is disabled

#### Scenario: Instruct triggers in-place API call
- **WHEN** the user submits instructions via the inline Instruct button
- **THEN** the `/api/instruct` endpoint is called with the ticket ID and instructions

#### Scenario: Restart triggers appropriate API call
- **WHEN** the user submits instructions via "Restart Assess"
- **THEN** the `/api/reassess` endpoint is called with the instructions as feedback
- **WHEN** the user submits instructions via "Restart Plan" or "Restart Implement"
- **THEN** the `/api/retry` endpoint is called with the instructions

