## ADDED Requirements

### Requirement: Test-first and lint-aware implementation
The implementation script SHALL instruct Claude Code to discover project-specific rules (linters, formatters, code style configs) and run all existing tests before making any code changes. After implementation, it SHALL run the full test suite and all linters/formatters again, fixing any failures or violations before finishing.

#### Scenario: Project rules discovered before implementation
- **WHEN** Claude Code starts implementing a ticket
- **THEN** it first checks for project-specific linters, formatters, and code style configs (e.g. ESLint, Prettier, Checkstyle, ktlint) and notes them

#### Scenario: Tests run before implementation
- **WHEN** Claude Code starts implementing a ticket
- **THEN** it runs all existing tests (unit tests, integration tests) and notes the results

#### Scenario: Tests run after implementation
- **WHEN** Claude Code finishes implementing the tasks
- **THEN** it runs the full test suite again and fixes any failures

#### Scenario: Linters run after implementation
- **WHEN** Claude Code finishes implementing the tasks
- **THEN** it runs all project linters/formatters and fixes any violations

### Requirement: Implement ticket in existing worktree
The system SHALL invoke Claude Code in headless mode with `--dangerously-skip-permissions` from the ticket's existing worktree, running `/opsx:apply` to implement the planned tasks.

#### Scenario: Successful implementation
- **WHEN** the user triggers implementation for a ticket in `plan_ready` state
- **THEN** Claude Code implements the tasks in the worktree and commits are pushed

#### Scenario: Implementation encounters blockers
- **WHEN** Claude Code encounters errors during implementation
- **THEN** the ticket state is set to `blocked` with details

### Requirement: Verify implementation after apply
The system SHALL run `/opsx:verify` after implementation to check correctness. If verify produces code changes (fixes), they are committed and verification is retried, up to 2 attempts.

#### Scenario: Verification passes
- **WHEN** `/opsx:verify` runs and finds no issues
- **THEN** the pipeline proceeds to archive

#### Scenario: Verification finds issues
- **WHEN** `/opsx:verify` produces code fixes
- **THEN** the fixes are committed and verification is retried

#### Scenario: Verification retries exhausted
- **WHEN** verification still produces changes after 2 attempts
- **THEN** the pipeline proceeds to archive with the latest fixes committed

### Requirement: Archive change after implementation
The system SHALL run `/opsx:archive` after verification to clean up the OpenSpec change artifacts. Any resulting file changes are committed.

#### Scenario: Change archived
- **WHEN** implementation and verification complete
- **THEN** `/opsx:archive` is run and any changes are committed

### Requirement: Mark PR as ready for review after implementation
The system SHALL run `gh pr ready` to convert the draft PR to a regular PR after implementation, verification, and archiving complete. The PR is NOT auto-merged — the user must review and merge manually on GitHub.

#### Scenario: PR marked ready
- **WHEN** implementation, verification, and archiving complete successfully
- **THEN** the draft PR is converted to ready for review
- **AND** the user must manually approve and merge the PR on GitHub

### Requirement: Store implementation summary
The system SHALL capture the last ~3000 characters of Claude's implementation output (plus verification output) and store it as the ticket's summary for display on the dashboard.

#### Scenario: Implementation summary stored
- **WHEN** implementation completes
- **THEN** the implementation and verification output summary is stored on the ticket

### Requirement: Post implementation notification to GitHub issue
The system SHALL post a plain text comment on the GitHub issue when the PR is ready for review. Comments SHALL use plain text only — no markdown formatting.

#### Scenario: Implementation comment posted
- **WHEN** implementation completes and PR is ready
- **THEN** a plain text comment is posted on the GitHub issue with the PR URL

### Requirement: Update ticket state after implementation
The system SHALL update the ticket state to `implemented` with the PR URL on success, or `blocked` with details on failure.

#### Scenario: State updated to implemented
- **WHEN** implementation and PR update succeed
- **THEN** the ticket state is `implemented` with the PR URL stored
