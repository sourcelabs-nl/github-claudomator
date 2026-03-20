## Context

The Claudomator dashboard is a Next.js application with API routes that spawn shell scripts, which in turn invoke Claude Code. The GitHub integration uses the `gh` CLI via `execSync`. State is managed in SQLite via Drizzle ORM. There are currently no tests of any kind in the dashboard.

The core challenge: the real scripts call Claude Code (expensive, non-deterministic), and GitHub calls use a CLI binary (not HTTP fetch), so standard HTTP mocking libraries like msw don't apply.

## Goals / Non-Goals

**Goals:**
- Functional tests that verify all dashboard actions work end-to-end through the UI
- Realistic async behavior in mocks (streaming logs, delayed responses)
- Complete database isolation from production data
- Test all ticket lifecycle actions: scan, assess, plan, implement, instruct, interrupt, restart, dismiss, archive, retry

**Non-Goals:**
- Unit tests for individual lib functions (not needed now)
- Testing actual Claude Code output quality
- Testing shell script internals (they're mocked at the `runScript` boundary)
- Performance or load testing

## Decisions

### Mock boundary: `runScript()` in runner.ts

**Decision:** Add an environment-driven mock inside `runScript()`. When `TEST_MODE=true`, instead of spawning a real bash process, it loads a fixture file based on the script name, streams fake log lines to the database over 1-2 seconds, then resolves with the canned `{ exitCode, stdout, stderr }`.

**Why this boundary:** `runScript()` is the single point where the dashboard calls into shell scripts. All 8 API route files import it. Mocking here captures the full integration: API route handling, database state transitions, log streaming, and process tracking.

**Why environment-driven (not module mock):** Playwright tests run against a real Next.js server process. Module-level mocks (`vi.mock`) only work within the same process. The mock must live inside the server code, activated by an environment variable.

**Production safety:** The mock code path is gated behind `TEST_MODE=true`. In production, `TEST_MODE` is never set, so the real `spawn` path executes. The mock module is imported lazily (only when `TEST_MODE` is true) so it has zero impact on production bundles.

### Mock boundary: fake `gh` CLI for GitHub

**Decision:** Create a shell script at `dashboard/e2e/bin/gh` that parses arguments and returns fixture JSON. Tests prepend this directory to `PATH` so the fake `gh` is found before the real one.

**Why a CLI shim (not function mocking):** All GitHub calls in `lib/github.ts` use `execSync("gh api ...")`. There's no HTTP layer to intercept. A fake binary on PATH is the cleanest way to intercept these calls without modifying production code.

**Matching logic:** The fake `gh` script matches on subcommand and URL patterns:
- `gh api repos/*/issues/*` returns issue fixtures
- `gh api graphql` returns project board fixtures
- `gh api repos/*/issues/*/comments` returns comment fixtures
- Unmatched calls return an error (fail-fast in tests)

### Test database isolation

**Decision:** Tests use a dedicated `config.yaml` at `dashboard/e2e/config.yaml` with `data_dir` pointing to a temporary directory created per test run. The test setup creates a fresh SQLite database by running Drizzle migrations.

**Production safety:** The test config never references `/data/` or any production path. The temp directory is cleaned up after tests complete. The test server runs on a different port (3001) to avoid conflicts with a running dashboard.

### Test framework: Playwright

**Decision:** Use Playwright for all functional tests. No separate Vitest API test layer.

**Why Playwright only:** The user wants to verify "does the UI still work, all actions." Playwright tests the full stack: browser renders the UI, clicks trigger API calls, API calls hit the mock layer, database state changes, UI updates. A separate API test layer would duplicate coverage without adding UI verification.

### Fixture structure

**Decision:** Fixtures are organized by type:

```
dashboard/e2e/
  fixtures/
    scripts/                    # runScript mock responses
      assess-success.json       # { exitCode: 0, stdout: "...", stderr: "..." }
      assess-clarification.json
      plan-success.json
      implement-success.json
      implement-no-changes.json
    github/                     # gh CLI mock responses
      issue-simple.json
      issue-complex.json
      project-board.json
      comments-empty.json
```

Each script fixture includes both the `stdout` (JSON result) and `stderr` (log lines) that would be produced by a real run. The mock streams `stderr` lines incrementally to simulate real behavior.

### Test configuration

**Decision:** A `dashboard/e2e/config.yaml` test configuration file with:
- `data_dir` pointing to a temp directory
- A fake target repo (`test-org/test-repo`)
- `isolation.mode: "none"` (scripts are mocked, no real Docker needed)

## Risks / Trade-offs

- **Mock drift:** If script output formats change, fixtures become stale. Mitigation: fixtures are based on actual script output, and test failures will surface drift.
- **Small production code change:** Adding the `TEST_MODE` check in `runScript()` touches production code. Mitigation: it's a simple conditional at the top of the function, gated behind an env var, with lazy import of the mock module.
- **Fake `gh` maintenance:** New GitHub API calls in `lib/github.ts` need corresponding fake responses. Mitigation: unmatched calls fail the test immediately, making missing fixtures obvious.

## Migration Plan

No migration needed. This is purely additive test infrastructure.

## Open Questions

None.
