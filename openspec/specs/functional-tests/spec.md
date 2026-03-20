# Functional Tests

## Purpose
Playwright E2E test suite covering all dashboard ticket lifecycle actions with mock script execution, fake GitHub CLI, and isolated test database.

## Requirements

### Requirement: Playwright test suite covers all dashboard actions

The dashboard SHALL include a Playwright E2E test suite under `dashboard/e2e/` that tests every ticket lifecycle action through the browser UI.

#### Scenario: Scan discovers and assesses tickets
- **WHEN** the test clicks the refresh/scan button
- **THEN** the mock `gh` CLI returns project board fixtures with ready tickets
- **AND** the dashboard creates ticket records in the test database
- **AND** assessment is triggered automatically
- **AND** the UI shows tickets transitioning to "assessing" then "assessed"

#### Scenario: Implement action triggers implementation script
- **WHEN** a ticket is in "assessed" state and the test clicks "Implement"
- **THEN** `runScript` is called with `implement-ticket.sh` and the correct arguments
- **AND** the mock streams log lines to the database over 1-2 seconds
- **AND** the ticket transitions to "implementing" then "implemented"
- **AND** the UI displays the PR URL from the mock response

#### Scenario: Plan action triggers planning script
- **WHEN** a ticket is in "assessed" state and the test clicks "Plan"
- **THEN** `runScript` is called with `plan-ticket.sh` and the correct arguments
- **AND** the ticket transitions to "planning" then "planned"

#### Scenario: Instruct action re-runs with instructions
- **WHEN** a ticket is in a post-assessment state and the test clicks "Instruct"
- **AND** enters instructions in the dialog
- **THEN** `runScript` is called with `instruct-ticket.sh` and the instructions are passed as arguments

#### Scenario: Interrupt action stops running process
- **WHEN** a ticket has a running script (mock in progress)
- **AND** the test clicks "Interrupt"
- **THEN** the running process is stopped
- **AND** the ticket returns to its pre-running state

#### Scenario: Restart action resets ticket
- **WHEN** the test clicks "Restart" on a ticket and confirms the dialog
- **THEN** `runScript` is called with `restart-ticket.sh`
- **AND** the ticket state resets to "queued"

#### Scenario: Dismiss action cleans up ticket
- **WHEN** the test clicks "Dismiss" on a ticket and confirms the dialog
- **THEN** the ticket state changes to "dismissed"

#### Scenario: Archive action completes ticket
- **WHEN** the test clicks "Archive" on a ticket and confirms the dialog
- **THEN** the ticket state changes to "archived"

#### Scenario: Retry action detects correct stage
- **WHEN** a ticket is in "blocked" state after a failed implementation
- **AND** the test clicks "Retry"
- **THEN** `runScript` is called with the script for the stage that failed

### Requirement: Tests use isolated test database

All functional tests SHALL use a dedicated test database in a temporary directory, never the production database.

#### Scenario: Test database created fresh per run
- **WHEN** the test suite starts
- **THEN** a temporary directory is created
- **AND** `config.yaml` for tests points `data_dir` to this temporary directory
- **AND** Drizzle migrations are applied to create a fresh `automation.db`

#### Scenario: Production database never accessed
- **WHEN** any test runs
- **THEN** the test server uses only the test database
- **AND** the `/data/automation.db` file is never read or written

#### Scenario: Test database cleaned up after run
- **WHEN** the test suite completes
- **THEN** the temporary directory and test database are removed

### Requirement: Test server runs on separate port

The test dashboard server SHALL run on port 3001 (or another non-default port) to avoid conflicts with a running production dashboard.

#### Scenario: Test server does not conflict with production
- **WHEN** the production dashboard is running on port 3000
- **AND** the test suite starts
- **THEN** the test server starts on port 3001
- **AND** both servers run without conflict
