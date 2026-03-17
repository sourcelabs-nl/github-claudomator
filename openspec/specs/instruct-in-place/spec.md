# instruct-in-place Specification

## Purpose
TBD

## Requirements
### Requirement: In-place instruct API endpoint
The dashboard SHALL provide a `/api/instruct` POST endpoint that accepts a ticket ID and instruction string. The endpoint SHALL validate that the ticket is in `implemented` or `blocked` state (with implementation progress), transition the ticket to `implementing`, run the instruction on the existing worktree, and return the ticket to `implemented` on completion.

#### Scenario: Instruct on implemented ticket
- **WHEN** the user submits an instruction for a ticket in `implemented` state
- **THEN** the ticket transitions to `implementing`
- **AND** `instruct-ticket.sh` runs in the existing worktree with the instruction
- **AND** on success, the ticket returns to `implemented` with updated summary

#### Scenario: Instruct on blocked ticket with implementation progress
- **WHEN** the user submits an instruction for a ticket in `blocked` state
- **AND** the ticket has a `pr_url` or `implementation_summary`
- **THEN** the ticket transitions to `implementing`
- **AND** `instruct-ticket.sh` runs in the existing worktree with the instruction

#### Scenario: Instruct rejected for non-implementation blocked ticket
- **WHEN** the user submits an instruction for a ticket in `blocked` state
- **AND** the ticket has no `pr_url` and no `implementation_summary`
- **THEN** the endpoint returns a 400 error

#### Scenario: Instruct rejected for wrong state
- **WHEN** the user submits an instruction for a ticket not in `implemented` or `blocked` state
- **THEN** the endpoint returns a 400 error

### Requirement: In-place instruct script
The `instruct-ticket.sh` script SHALL run a Claude instruction on an existing worktree without restarting the implementation stage. It SHALL NOT recreate the worktree, rebase, or run quality check preambles. It SHALL commit and push any changes made by Claude.

#### Scenario: Script runs instruction in existing worktree
- **WHEN** `instruct-ticket.sh` is called with an issue number, title, and instruction
- **THEN** it enters the existing worktree directory
- **AND** runs Claude with the instruction text
- **AND** commits any changes with a descriptive message
- **AND** pushes to the remote branch

#### Scenario: Script fails when worktree does not exist
- **WHEN** `instruct-ticket.sh` is called and the worktree directory does not exist
- **THEN** it outputs an error JSON and exits with non-zero status

### Requirement: Instruction logged as stage divider
Both the in-place instruct and restart actions SHALL log the user's instruction as a timestamped stage divider in the ticket logs, so the instruction text is visible in the log output.

#### Scenario: Instruct action logs instruction
- **WHEN** an in-place instruct action runs
- **THEN** a stage divider is appended: `Instruct: "<instruction text>"`

#### Scenario: Restart action logs instruction
- **WHEN** a restart stage action runs with instructions
- **THEN** a stage divider is appended: `Restart <Stage>: "<instruction text>"`
