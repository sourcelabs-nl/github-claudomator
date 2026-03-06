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

### Requirement: Include issue screenshots in assessment
The system SHALL extract image URLs from the issue body and comments (markdown image syntax), download them to a temporary directory, and instruct Claude to read them during assessment. Images are cleaned up after the assessment completes and are never committed to the repository.

#### Scenario: Issue with screenshots
- **WHEN** an issue body or comment contains markdown images (`![...](url)`)
- **THEN** the images are downloaded to a temp directory and Claude is instructed to view them before assessing

#### Scenario: Issue without screenshots
- **WHEN** an issue contains no markdown images
- **THEN** the assessment proceeds normally without image references

#### Scenario: Image download failure
- **WHEN** an image URL fails to download
- **THEN** that image is skipped and the assessment proceeds with the remaining images

### Requirement: Post assessment results to GitHub
The system SHALL post assessment questions as a comment on the GitHub issue when the ticket needs clarification.

#### Scenario: Questions posted to GitHub
- **WHEN** a ticket is assessed as unclear
- **THEN** a comment is added to the GitHub issue listing the specific questions
