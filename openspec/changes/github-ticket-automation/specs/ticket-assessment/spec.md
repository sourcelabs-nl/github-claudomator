## ADDED Requirements

### Requirement: Assess ticket clarity using Claude Code headless
The system SHALL invoke Claude Code in headless mode (`claude -p`) with the ticket's title, body, and comment thread, asking it to evaluate whether the ticket is clear enough to plan implementation.

#### Scenario: Ticket is clear
- **WHEN** Claude Code determines the ticket has sufficient acceptance criteria, bounded scope, and enough context
- **THEN** the assessment returns `status: "clear"` with a brief summary

#### Scenario: Ticket is unclear
- **WHEN** Claude Code determines the ticket lacks clarity
- **THEN** the assessment returns `status: "needs_clarification"` with a list of specific questions

### Requirement: Assessment criteria
The system SHALL evaluate tickets against: (1) has clear acceptance criteria or expected behavior, (2) has bounded scope for a single PR, (3) has enough technical context to begin.

#### Scenario: Missing acceptance criteria
- **WHEN** a ticket has no acceptance criteria or expected behavior
- **THEN** the assessment returns `needs_clarification` with a question asking for acceptance criteria

### Requirement: Post assessment results to GitHub
The system SHALL post assessment questions as a comment on the GitHub issue when the ticket needs clarification.

#### Scenario: Questions posted to GitHub
- **WHEN** a ticket is assessed as unclear
- **THEN** a comment is added to the GitHub issue listing the specific questions
