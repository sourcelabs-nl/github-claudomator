## MODIFIED Requirements

### Requirement: Assess ticket clarity using Claude Code headless
The system SHALL invoke Claude Code in headless mode (`claude -p`) from inside the cloned target repository, with the ticket's title, body, and comment thread, asking it to evaluate whether the ticket is clear enough to plan implementation. When the assessment determines a ticket is a bug report that appears invalid, the ticket SHALL transition to `assessed` state with the rejection reason stored in the assessment summary, NOT to a separate `rejected` state.

#### Scenario: Ticket is clear
- **WHEN** Claude Code determines the ticket has sufficient acceptance criteria, bounded scope, and enough context
- **THEN** the assessment returns `status: "clear"` with a detailed `summary`, concrete `steps`, and explicit `assumptions`

#### Scenario: Ticket is unclear
- **WHEN** Claude Code determines the ticket lacks clarity
- **THEN** the assessment returns `status: "needs_clarification"` with a list of specific questions

#### Scenario: Bug report is rejected
- **WHEN** Claude Code determines a bug report appears invalid
- **THEN** the ticket transitions to `assessed` state
- **AND** the rejection reason is stored in the assessment summary
- **AND** the assessment summary clearly indicates the ticket was rejected (e.g. prefixed with "Rejected:")
