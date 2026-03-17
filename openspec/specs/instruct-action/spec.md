# instruct-action Specification

## Purpose
TBD - created by archiving change simplify-actions-and-buttons. Update Purpose after archive.
## Requirements
### Requirement: Instruct button on completion and blocked states
The dashboard SHALL display an "Instruct" inline button on tickets in `assessed`, `plan_ready`, `implemented`, and `blocked` states. Clicking it opens the InstructDialog.

#### Scenario: Instruct button visible on assessed ticket
- **WHEN** a ticket is in `assessed` state
- **THEN** an "Instruct" button is displayed inline alongside Plan and Implement buttons

#### Scenario: Instruct button visible on plan_ready ticket
- **WHEN** a ticket is in `plan_ready` state
- **THEN** an "Instruct" button is displayed inline alongside the Implement and Review Plan buttons

#### Scenario: Instruct button visible on implemented ticket
- **WHEN** a ticket is in `implemented` state
- **THEN** an "Instruct" button is displayed inline alongside Review PR and Archive buttons

#### Scenario: Instruct button visible on blocked ticket
- **WHEN** a ticket is in `blocked` state
- **THEN** an "Instruct" button is displayed inline alongside the Retry button

### Requirement: InstructDialog with clear consequence
The InstructDialog SHALL display a textarea for user instructions and a "Claude will:" line that explains what action will be triggered based on the ticket's current state. The instructions field is required — the submit button is disabled when empty.

#### Scenario: InstructDialog for assessed ticket
- **WHEN** the user opens the InstructDialog on an `assessed` ticket
- **THEN** the dialog shows "Claude will: re-assess this ticket"
- **AND** the textarea placeholder reads "Tell Claude what to focus on or correct..."

#### Scenario: InstructDialog for plan_ready ticket
- **WHEN** the user opens the InstructDialog on a `plan_ready` ticket
- **THEN** the dialog shows "Claude will: re-plan this ticket"

#### Scenario: InstructDialog for implemented ticket
- **WHEN** the user opens the InstructDialog on an `implemented` ticket
- **THEN** the dialog shows "Claude will: re-implement this ticket"

#### Scenario: InstructDialog for blocked ticket
- **WHEN** the user opens the InstructDialog on a `blocked` ticket
- **THEN** the dialog shows "Claude will: retry from where it failed"

#### Scenario: Submit disabled when instructions empty
- **WHEN** the instructions textarea is empty
- **THEN** the "Run" submit button is disabled

#### Scenario: Instruct triggers appropriate API call
- **WHEN** the user submits instructions on an `assessed` ticket
- **THEN** the `/api/reassess` endpoint is called with the instructions as feedback
- **WHEN** the user submits instructions on a `plan_ready`, `implemented`, or `blocked` ticket
- **THEN** the `/api/retry` endpoint is called with the instructions

