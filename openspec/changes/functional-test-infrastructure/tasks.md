## 1. Test Infrastructure Setup

- [x] 1.1 Install Playwright as dev dependency in dashboard (`npm init playwright@latest` or manual setup)
- [x] 1.2 Create `dashboard/e2e/playwright.config.ts` with webServer config (starts dashboard on port 3001 with `TEST_MODE=true`), test directory, and timeout settings
- [x] 1.3 Create `dashboard/e2e/config.yaml` test configuration with `data_dir` pointing to a temp directory, fake target repo, and `isolation.mode: "none"`
- [x] 1.4 Add npm scripts to `dashboard/package.json`: `test:e2e` (run playwright), `test:e2e:headed` (run with browser visible), `test:e2e:report` (show report)

## 2. Mock Layer

- [x] 2.1 Create `dashboard/src/lib/mock-runner.ts` with a mock `runScript` implementation that loads fixtures, streams stderr lines asynchronously, tracks mock processes, and resolves with canned results
- [x] 2.2 Add `TEST_MODE` check at the top of `runScript()` in `dashboard/src/lib/runner.ts` that delegates to the mock when active (lazy import to avoid production impact)
- [x] 2.3 Add `POST /api/test/configure` endpoint that allows tests to set which fixture a script should return on the next call (only available when `TEST_MODE=true`)
- [x] 2.4 Create `dashboard/e2e/bin/gh` fake CLI script that matches arguments against patterns and returns fixture JSON, with fail-fast on unmatched calls

## 3. Test Fixtures

- [x] 3.1 Create script output fixtures: `dashboard/e2e/fixtures/scripts/assess-success.json`, `assess-clarification.json`, `plan-success.json`, `implement-success.json`, `implement-no-changes.json` with realistic JSON matching actual script output formats
- [x] 3.2 Create GitHub API fixtures: `dashboard/e2e/fixtures/github/issue-simple.json`, `issue-complex.json`, `project-board.json`, `comments-empty.json` matching actual `gh api` output formats

## 4. Test Setup Helpers

- [x] 4.1 Create `dashboard/e2e/setup/global-setup.ts` and `global-teardown.ts` global setup that creates a temp directory, copies test config, runs Drizzle migrations to create a fresh database, and starts the dashboard
- [x] 4.2 Create `dashboard/e2e/setup/test-helpers.ts` and `api/test/seed` endpoint with helper functions: `seedTicket(state, overrides)` to insert test tickets directly into the database, `waitForState(ticketId, state)` to poll until a ticket reaches a state, and `getTicketFromDb(ticketId)` to read ticket state

## 5. Functional Tests

- [x] 5.1 Create `dashboard/e2e/tests/scan.spec.ts`: test that clicking refresh triggers scan, creates tickets, and triggers auto-assessment
- [x] 5.2 Create `dashboard/e2e/tests/implement.spec.ts`: seed assessed ticket, click Implement, verify state transitions and PR URL display
- [x] 5.3 Create `dashboard/e2e/tests/plan.spec.ts`: seed assessed ticket, click Plan, verify state transitions to planned
- [x] 5.4 Create `dashboard/e2e/tests/instruct.spec.ts`: seed ticket, click Instruct, enter instructions, verify script called with instructions
- [x] 5.5 Create `dashboard/e2e/tests/interrupt.spec.ts`: start a long-running mock, click Interrupt, verify process stopped and state recovered
- [x] 5.6 Create `dashboard/e2e/tests/restart.spec.ts`: seed implemented ticket, click Restart, confirm dialog, verify state reset to queued
- [x] 5.7 Create `dashboard/e2e/tests/dismiss.spec.ts`: seed ticket, click Dismiss, confirm dialog, verify state = dismissed
- [x] 5.8 Create `dashboard/e2e/tests/archive.spec.ts`: seed implemented ticket, click Archive, confirm dialog, verify state = archived
- [x] 5.9 Create `dashboard/e2e/tests/retry.spec.ts`: seed blocked ticket, click Retry, verify correct script is called for the failed stage
