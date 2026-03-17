## MODIFIED Requirements

### Requirement: Auto-assess, manual-plan pipeline
Importing tickets SHALL NOT automatically trigger assessment. Tickets are imported as `ready` and require explicit claiming to begin assessment. The user MUST explicitly click [Claim] on a `ready` ticket to trigger the claim protocol and start assessment. The user MUST explicitly click "Plan" on an `assessed` or `blocked` ticket to begin planning. The user MUST explicitly click "Implement" to begin implementation.

#### Scenario: Imported tickets are ready, not auto-assessed
- **WHEN** tickets are imported via "Refresh"
- **THEN** each new ticket is added with state `ready`
- **AND** no automatic assessment is triggered

#### Scenario: Claiming triggers assessment
- **WHEN** the user clicks [Claim] on a `ready` ticket
- **THEN** the claim protocol executes, and on success the ticket transitions through `ready` → `assessing` → `assessed` (or `needs_clarification`)

#### Scenario: Planning requires explicit start
- **WHEN** a ticket is in `assessed` or `blocked` state
- **THEN** planning only begins when the user clicks "Plan"

#### Scenario: Implementation requires explicit approval
- **WHEN** a ticket is in `plan_ready` state
- **THEN** implementation only begins when the user clicks "Implement"

#### Scenario: Direct implementation from assessed state
- **WHEN** a ticket is in `assessed` state
- **AND** the user clicks "Implement"
- **THEN** the ticket transitions directly from `assessed` to `implementing`

### Requirement: SQLite database schema
The system SHALL maintain a SQLite database with:
- A `tickets` table (id, issue_number, repo, title, state, assessment_summary, plan_summary, implementation_summary, questions, pr_url, feedback, clarification_comment_id, assessment_comment_id, description, pid, complexity, openspec_available, claimed_by, created_at, updated_at)
- A `notifications` table (id, ticket_id, event_type, message, created_at)
- A `ticket_logs` table (id, ticket_id, stream, content, created_at)

Valid states: ready, assessing, assessed, needs_clarification, planning, plan_ready, approved, implementing, implemented, blocked, dismissed, archived, unavailable.

The `claimed_by` column (TEXT, nullable) stores the `instance_id` of the Claudomator instance that claimed the ticket.

The database uses WAL mode for concurrent read/write access. Migrations are handled by Drizzle ORM — `migrate()` is called on startup to apply any pending migrations from `dashboard/drizzle/`.

#### Scenario: Ticket record created on import
- **WHEN** a new ticket is imported
- **THEN** a row is inserted into the `tickets` table with state `ready`

#### Scenario: Claimed_by set on successful claim
- **WHEN** a ticket is successfully claimed
- **THEN** the `claimed_by` column is set to the claiming instance's `instance_id`

#### Scenario: Ticket stores openspec_available
- **WHEN** a ticket is created or updated during scan
- **THEN** the `openspec_available` column reflects whether the target repo has an `openspec/` directory

### Requirement: Recovery of stuck tickets
The system SHALL automatically detect and recover tickets stuck in active states (`implementing`, `planning`, `assessing`) due to server restarts. Recovery runs as part of the `/api/tickets` poll cycle, throttled to at most once every 30 seconds. Tickets in `ready` and `unavailable` states are not subject to recovery.

#### Scenario: Server restarts during assessment
- **WHEN** the server restarts while a ticket is in `assessing` state
- **AND** the script had completed
- **THEN** the system recovers the ticket to `assessed` or `needs_clarification` based on the result

#### Scenario: Ready tickets not recovered
- **WHEN** the server restarts
- **THEN** tickets in `ready` state remain in `ready` state without recovery intervention

## ADDED Requirements

### Requirement: State migration from queued to ready
A Drizzle migration SHALL update all existing tickets in `queued` state to `ready` state. This ensures backward compatibility with tickets imported before the claiming feature.

#### Scenario: Existing queued tickets migrated
- **WHEN** the migration runs on an existing database
- **THEN** all tickets with state `queued` are updated to state `ready`

#### Scenario: New databases unaffected
- **WHEN** the migration runs on a fresh database
- **THEN** no rows are affected (no queued tickets exist)
