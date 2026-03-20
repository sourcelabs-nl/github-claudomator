# Test Mock Layer

## Purpose
Environment-driven mock layer for `runScript()` and `gh` CLI that simulates realistic async behavior using fixture data, enabling functional tests without real Claude Code or GitHub API calls.

## Requirements

### Requirement: Environment-driven mock for runScript

When `TEST_MODE=true` is set, `runScript()` in `runner.ts` SHALL load fixture data instead of spawning a real bash process. The mock SHALL simulate realistic async behavior.

#### Scenario: Mock activated by environment variable
- **WHEN** `TEST_MODE` environment variable is set to `"true"`
- **THEN** `runScript()` SHALL use the mock implementation
- **AND** SHALL NOT spawn any real bash processes

#### Scenario: Mock inactive in production
- **WHEN** `TEST_MODE` is not set or set to any value other than `"true"`
- **THEN** `runScript()` SHALL use the real `spawn` implementation
- **AND** the mock module SHALL NOT be imported

#### Scenario: Mock returns fixture based on script name
- **WHEN** `runScript("assess-ticket.sh", args)` is called in test mode
- **THEN** the mock SHALL load the fixture for `assess-ticket.sh`
- **AND** SHALL resolve with `{ exitCode, stdout, stderr }` from the fixture

#### Scenario: Mock streams log lines asynchronously
- **WHEN** `runScript` is called in test mode with a `ticketId`
- **THEN** the mock SHALL stream `stderr` lines from the fixture to the database via `appendTicketLog` over 1-2 seconds
- **AND** SHALL resolve the promise only after streaming completes
- **AND** the dashboard logs SHALL show the streamed lines in real time

#### Scenario: Mock tracks process for interrupt testing
- **WHEN** `runScript` is called in test mode with a `ticketId`
- **THEN** a mock process entry SHALL be registered so `interruptScript()` can find and "kill" it
- **AND** interrupting SHALL cause the mock to reject or resolve early

#### Scenario: Mock supports configurable fixture per test
- **WHEN** a test needs a specific scenario (e.g., implementation with no changes)
- **THEN** the test SHALL be able to configure which fixture `runScript` returns for the next call
- **AND** this configuration SHALL be available via an API endpoint (e.g., `POST /api/test/configure`)

### Requirement: Fake gh CLI for GitHub API calls

The test infrastructure SHALL include a shell script at `dashboard/e2e/bin/gh` that intercepts `gh` CLI calls and returns fixture JSON.

#### Scenario: Fake gh returns issue data
- **WHEN** the dashboard calls `gh api repos/{owner}/{repo}/issues/{number}`
- **AND** the fake `gh` is on PATH
- **THEN** the fake script SHALL return the issue fixture JSON

#### Scenario: Fake gh returns project board data
- **WHEN** the dashboard calls `gh api graphql` with a project board query
- **THEN** the fake script SHALL return the project board fixture JSON

#### Scenario: Fake gh handles comment operations
- **WHEN** the dashboard calls `gh api` to post or update a comment
- **THEN** the fake script SHALL return a success response
- **AND** SHALL NOT make any real GitHub API calls

#### Scenario: Fake gh fails on unmatched calls
- **WHEN** the dashboard calls `gh` with arguments that don't match any fixture
- **THEN** the fake script SHALL exit with a non-zero status
- **AND** SHALL print the unmatched arguments to stderr for debugging

### Requirement: Test fixtures represent realistic script output

Test fixtures SHALL contain realistic JSON output matching the actual format produced by pipeline scripts.

#### Scenario: Assessment success fixture
- **WHEN** the assess-success fixture is loaded
- **THEN** it SHALL contain a valid assessment JSON with status, summary, complexity, steps, and assumptions fields

#### Scenario: Assessment needs-clarification fixture
- **WHEN** the assess-clarification fixture is loaded
- **THEN** it SHALL contain a valid assessment JSON with status `"needs_clarification"` and questions array

#### Scenario: Implementation success fixture
- **WHEN** the implement-success fixture is loaded
- **THEN** it SHALL contain a valid implementation JSON with PR URL and summary

#### Scenario: Implementation no-changes fixture
- **WHEN** the implement-no-changes fixture is loaded
- **THEN** it SHALL contain output indicating no file changes were made
