## MODIFIED Requirements

### Requirement: SQLite database schema
The system SHALL maintain a SQLite database with:
- A `tickets` table (id, issue_number, repo, title, state, assessment_summary, plan_summary, implementation_summary, questions, pr_url, feedback, clarification_comment_id, assessment_comment_id, description, pid, complexity, openspec_available, created_at, updated_at)
- A `notifications` table (id, ticket_id, event_type, message, created_at)
- A `ticket_logs` table (id, ticket_id, stream, content, created_at)

Valid states: queued, assessing, assessed, needs_clarification, planning, plan_ready, approved, implementing, implemented, blocked, dismissed, archived.

The database uses WAL mode for concurrent read/write access. Migrations are handled inline — new columns are added on startup if they don't exist.

#### Scenario: Ticket record created on import
- **WHEN** a new ticket is imported
- **THEN** a row is inserted into the `tickets` table with state `queued`

#### Scenario: Ticket stores openspec_available
- **WHEN** a ticket is created or updated during scan
- **THEN** the `openspec_available` column reflects whether the target repo has an `openspec/` directory

#### Scenario: Notification created on state change
- **WHEN** a ticket's state changes
- **THEN** a row is inserted into the `notifications` table

#### Scenario: Log entry created on script output
- **WHEN** a pipeline script produces stdout/stderr
- **THEN** a row is inserted into the `ticket_logs` table

#### Scenario: Log entry created on hook event
- **WHEN** Claude Code completes a tool use and the HTTP hook fires
- **THEN** a row is inserted into the `ticket_logs` table with `stream = 'hook'`
