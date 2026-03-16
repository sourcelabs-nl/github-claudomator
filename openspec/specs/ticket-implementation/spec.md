# Ticket Implementation

## Purpose
Implement planned tickets by invoking Claude Code in the ticket's worktree to apply changes, verify correctness, archive OpenSpec artifacts, and prepare the PR for review.

## Requirements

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

### Requirement: Implement ticket in existing worktree with retry loop
The system SHALL invoke Claude Code in headless mode with `--dangerously-skip-permissions` from the ticket's existing worktree, running `/opsx:apply` to implement the planned tasks. If the worktree is missing or invalid (e.g., after a server restart), it is recreated from the remote branch. If the implementation produces no file changes (Claude blocked or failed silently), the system SHALL retry up to `max_impl_attempts` times (default 3, configurable in config.yaml) before proceeding.

#### Scenario: Successful implementation
- **WHEN** the user triggers implementation for a ticket in `plan_ready` state
- **THEN** Claude Code implements the tasks in the worktree and commits are pushed

#### Scenario: Implementation produces no changes
- **WHEN** Claude Code finishes but no files were changed (no git diff, no new files)
- **THEN** the system retries the implementation, up to `max_impl_attempts` times (configurable)
- **AND** each attempt is logged with its attempt number

#### Scenario: Implementation succeeds on retry
- **WHEN** a retry attempt produces file changes
- **THEN** the system stops retrying and proceeds with commit and verification

#### Scenario: All implementation attempts produce no changes
- **WHEN** all `max_impl_attempts` attempts produce no file changes
- **THEN** the system proceeds to the commit/verify steps (which will likely result in no changes)

#### Scenario: Worktree recreated if missing
- **WHEN** the worktree is missing or invalid at implementation time
- **AND** the remote branch exists
- **THEN** the worktree is recreated from the remote branch and implementation proceeds

#### Scenario: Worktree recreation fails
- **WHEN** the worktree is missing and the remote branch does not exist
- **THEN** the script returns an error indicating planning must run first

### Requirement: Optional implementation instructions
The implementation script SHALL accept an optional instructions parameter. When provided, these instructions are prepended to the Claude prompt to guide the implementation.

#### Scenario: User provides instructions
- **WHEN** the user enters instructions in the implementation dialog
- **THEN** the instructions are prepended to the Claude prompt as "ADDITIONAL INSTRUCTIONS FROM THE USER"

### Requirement: Rebase worktree onto latest default branch before implementation
The implementation script SHALL rebase the worktree onto `origin/main` (via the shared `sync_with_main` helper in `common.sh`) before starting Claude Code. This ensures implementation is based on the latest codebase, preventing conflicts and incorrect implementations caused by stale code.

#### Scenario: Worktree rebased before implementation
- **WHEN** implementation starts
- **THEN** `sync_with_main` fetches from origin and rebases the branch onto the latest `origin/main`

#### Scenario: Main branch has advanced since planning
- **WHEN** the main branch has received new commits since the plan was created
- **THEN** the worktree is rebased onto the latest main so the implementation accounts for recent changes

### Requirement: Verify implementation after apply
The system SHALL run `/opsx:verify` after implementation to check correctness. If verify produces code changes (fixes), they are committed and verification is retried, up to `max_verify_attempts` times (default 2, configurable in config.yaml).

#### Scenario: Verification passes
- **WHEN** `/opsx:verify` runs and finds no issues
- **THEN** the pipeline proceeds to archive

#### Scenario: Verification finds issues
- **WHEN** `/opsx:verify` produces code fixes
- **THEN** the fixes are committed and verification is retried

#### Scenario: Verification retries exhausted
- **WHEN** verification still produces changes after `max_verify_attempts` attempts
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
The system SHALL post a comment on the GitHub issue when the PR is ready for review, including the PR URL.

#### Scenario: Implementation comment posted
- **WHEN** implementation completes and PR is ready
- **THEN** a comment is posted on the GitHub issue with the PR URL

### Requirement: Update ticket state after implementation
The system SHALL update the ticket state to `implemented` with the PR URL on success, or `blocked` with details on failure. State updates are performed by the API route handler based on the script's JSON output.

#### Scenario: State updated to implemented
- **WHEN** implementation and PR update succeed
- **THEN** the ticket state is `implemented` with the PR URL stored

#### Scenario: State updated to blocked on failure
- **WHEN** the implementation script returns an error
- **THEN** the API route handler sets the ticket state to `blocked` with error details

### Requirement: Rebase before push
The implementation script SHALL run `git pull --rebase` before pushing to handle cases where the remote branch has diverged. This prevents push rejections.

#### Scenario: Remote branch ahead of local
- **WHEN** the remote branch has commits not in the local worktree
- **THEN** `git pull --rebase` rebases local commits on top before pushing
