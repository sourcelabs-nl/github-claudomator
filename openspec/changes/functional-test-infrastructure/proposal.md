## Why

The dashboard has zero test infrastructure. There is no way to verify that UI actions, API routes, script orchestration, and state transitions still work after code changes. Every change risks undetected regressions. The application's core integration points (API routes calling shell scripts, scripts returning JSON, state machine transitions in the database) are the most fragile parts and currently have no automated verification.

## What Changes

- Add Playwright E2E test infrastructure to the dashboard for functional testing of all ticket actions
- Add an environment-driven mock layer in `runScript()` that returns canned fixture responses with realistic async streaming behavior when `TEST_MODE=true`
- Add a fake `gh` CLI shim that returns fixture JSON for GitHub API calls during tests
- Add test fixtures for script outputs (assess, plan, implement success/failure) and GitHub API responses (issues, project board, comments)
- Add a test-specific `config.yaml` pointing to a temporary database directory (never the production `/data` directory)
- Add a small hook in `runner.ts` to enable the mock, controlled by `TEST_MODE` environment variable
- Add npm scripts for running tests

## Capabilities

### New Capabilities
- `functional-tests`: Playwright E2E test suite covering all dashboard actions with mock script execution and GitHub API fixtures
- `test-mock-layer`: Environment-driven mock for `runScript()` and `gh` CLI that simulates realistic async behavior using fixture data

### Modified Capabilities
None

## Impact

- **Dashboard code**: Small change in `runner.ts` to check `TEST_MODE` and route to mock implementation
- **New files**: Test infrastructure under `dashboard/e2e/` (tests, fixtures, setup, fake gh binary)
- **Dependencies**: Playwright added as dev dependency to dashboard
- **No production behavior changes**: Mock layer only activates when `TEST_MODE=true`
- **Database safety**: Tests use an isolated temp directory, never touch `/data/automation.db`
