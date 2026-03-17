# Ticket Assessment

## Purpose
Evaluate whether a GitHub ticket has sufficient clarity, acceptance criteria, and technical context to proceed with planning and implementation, using Claude Code in headless mode with full codebase access.
## Requirements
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

### Requirement: Codebase-aware assessment
The assessment prompt SHALL instruct Claude Code to search the codebase to answer its own questions before flagging anything as unclear. For example, if the issue mentions a database table, Claude should find and read the schema rather than asking about it.

#### Scenario: Claude uses codebase context
- **WHEN** Claude evaluates a ticket that references existing code (tables, files, patterns)
- **THEN** it searches and reads the relevant code before deciding if clarification is needed

### Requirement: Assessment criteria
The system SHALL evaluate tickets against: (1) has clear acceptance criteria or expected behavior, (2) has bounded scope for a single PR, (3) has enough technical context to begin.

#### Scenario: Missing acceptance criteria
- **WHEN** a ticket has no acceptance criteria or expected behavior
- **THEN** the assessment returns `needs_clarification` with a question asking for acceptance criteria

### Requirement: Include issue screenshots in assessment
The system SHALL extract image URLs from the issue body and comments (both markdown image syntax and HTML `<img>` tags), download them to a temporary directory with GitHub authentication, and instruct Claude to read them during assessment. Images are cleaned up after the assessment completes and are never committed to the repository. Downloaded files are validated to be actual images (not error pages).

#### Scenario: Issue with screenshots
- **WHEN** an issue body or comment contains images
- **THEN** the images are downloaded to a temp directory (with GitHub auth token for private URLs) and Claude is instructed to view them before assessing

#### Scenario: Issue without screenshots
- **WHEN** an issue contains no images
- **THEN** the assessment proceeds normally without image references

#### Scenario: Image download failure
- **WHEN** an image URL fails to download
- **THEN** that image is skipped and the assessment proceeds with the remaining images

#### Scenario: Downloaded file is not an image
- **WHEN** a downloaded file is not a valid image (e.g. an HTML error page or "Not Found" text)
- **THEN** the file is deleted and the assessment proceeds without it

### Requirement: Validate assessment output
The system SHALL validate that the parsed assessment JSON has a valid `status` field (`clear` or `needs_clarification`). If the parsed JSON has an unexpected structure (e.g. an API error response), the ticket SHALL be marked as `blocked` instead of falsely marking it as assessed with empty data.

#### Scenario: Valid assessment result
- **WHEN** the assessment script returns JSON with `status: "clear"` or `status: "needs_clarification"`
- **THEN** the ticket is transitioned to the appropriate state

#### Scenario: Invalid assessment result (API error)
- **WHEN** the assessment script returns JSON without a valid `status` field (e.g. an API error)
- **THEN** the ticket is marked as `blocked` with error details
- **AND** the error is logged

### Requirement: Post assessment results to GitHub
The system SHALL post assessment results as a comment on the GitHub issue for both clear and unclear assessments. Clear assessments include the summary, steps, and assumptions. Unclear assessments list the specific questions. When re-assessing, the existing comment is updated rather than creating a duplicate.

#### Scenario: Clear assessment posted to GitHub
- **WHEN** a ticket is assessed as clear
- **THEN** a formatted comment is posted to the GitHub issue with the summary, steps, and assumptions

#### Scenario: Questions posted to GitHub
- **WHEN** a ticket is assessed as unclear
- **THEN** a comment is added to the GitHub issue listing the specific questions as a checklist

#### Scenario: Re-assessment updates existing comment
- **WHEN** a ticket is re-assessed and has an existing `assessment_comment_id`
- **THEN** the existing GitHub comment is updated rather than posting a new one

### Requirement: Repository freshness before assessment
The assessment script SHALL ensure the target repository is up-to-date before running Claude Code. It auto-clones the target repo if it doesn't exist, then runs `git fetch --prune`, checks out the default branch, and pulls latest changes.

#### Scenario: First assessment for a repo
- **WHEN** the target repo has not been cloned yet
- **THEN** the script clones it before assessment

#### Scenario: Subsequent assessment
- **WHEN** the target repo exists
- **THEN** the script fetches, checks out the default branch, and pulls latest changes

