## MODIFIED Requirements

### Requirement: Auto-assess, manual-plan pipeline
Importing tickets SHALL automatically trigger assessment. The user MUST explicitly click "Start" on an `assessed` or `blocked` ticket to begin planning. The user MUST explicitly click "Implement" to begin implementation. For assessed tickets, the user MAY choose to implement directly (skipping planning) or to plan first — both options SHALL be available regardless of the assessed complexity.

#### Scenario: Imported tickets are auto-assessed
- **WHEN** tickets are imported via "Refresh"
- **THEN** each new ticket is automatically assessed in concurrent batches (controlled by `max_concurrent_pipelines` config), transitioning through `queued` → `assessing` → `assessed` (or `needs_clarification`)

#### Scenario: Planning requires explicit start
- **WHEN** a ticket is in `assessed` or `blocked` state
- **THEN** planning only begins when the user clicks "Start"

#### Scenario: Implementation requires explicit approval
- **WHEN** a ticket is in `plan_ready` state
- **THEN** implementation only begins when the user clicks "Implement"

#### Scenario: Direct implementation from assessed state
- **WHEN** a ticket is in `assessed` state
- **AND** the user clicks "Implement"
- **THEN** the ticket transitions directly from `assessed` to `implementing` (skipping `planning`, `plan_ready`, and `approved` states)

## ADDED Requirements

### Requirement: Store complexity classification
The system SHALL store the `complexity` field from the assessment result on the ticket record. The `tickets` database table SHALL have a `complexity` column (TEXT, nullable). The complexity value is set during assessment and used by the dashboard to inform the user's decision.

#### Scenario: Complexity stored on assessment
- **WHEN** a ticket is assessed as `"clear"` with a `complexity` value
- **THEN** the `complexity` field is stored on the ticket record

#### Scenario: Complexity nullable for legacy tickets
- **WHEN** a ticket was assessed before the complexity feature existed
- **THEN** the `complexity` field is `NULL`

### Requirement: Worktree creation for direct implementation
When implementation is triggered for a ticket without an existing worktree or remote branch (direct implementation from assessed state), the implementation script SHALL create a fresh worktree and branch from the default branch instead of failing with an error.

#### Scenario: Direct implementation creates fresh worktree
- **WHEN** implementation starts for an assessed ticket with no prior planning
- **AND** no remote branch exists for the ticket
- **THEN** the script creates a new branch and worktree from the default branch

#### Scenario: Existing worktree reused
- **WHEN** implementation starts for a ticket that already has a worktree (e.g., from planning)
- **THEN** the existing worktree is used as before
