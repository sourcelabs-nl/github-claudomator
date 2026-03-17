## MODIFIED Requirements

### Requirement: Assess ticket clarity using Claude Code headless
The system SHALL invoke Claude Code in headless mode (`claude -p`) from inside the cloned target repository, with the ticket's title, body, and comment thread, asking it to evaluate whether the ticket is clear enough to plan implementation. The assessment SHALL also classify the ticket's complexity as `"simple"` or `"complex"` based on heuristic criteria.

#### Scenario: Ticket is clear
- **WHEN** Claude Code determines the ticket has sufficient acceptance criteria, bounded scope, and enough context
- **THEN** the assessment returns `status: "clear"` with a detailed `summary`, concrete `steps`, explicit `assumptions`, and a `complexity` classification

#### Scenario: Ticket is unclear
- **WHEN** Claude Code determines the ticket lacks clarity
- **THEN** the assessment returns `status: "needs_clarification"` with a list of specific questions
