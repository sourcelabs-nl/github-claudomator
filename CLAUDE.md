# Automation Pipeline

## Dashboard Server

Start and stop the dashboard using the scripts in the project root:

```bash
./start.sh   # starts the dashboard on http://localhost:3000 (background, logs to dashboard.log)
./stop.sh    # stops the dashboard (kills by PID + fallback kill on port 3000)
```

Never start the server with `npm run dev` directly — always use `./start.sh` so the PID is tracked and `./stop.sh` can cleanly shut it down.

## MANDATORY: Headless Claude Code Invocation

All `claude -p` invocations in pipeline scripts MUST use `--dangerously-skip-permissions`. This is required for headless mode to work without interactive permission prompts.

```bash
claude -p "<prompt>" --dangerously-skip-permissions
```

This applies to ALL scripts:
- `scripts/assess-ticket.sh`
- `scripts/plan-ticket.sh`
- `scripts/implement-ticket.sh`

Never invoke `claude -p` without `--dangerously-skip-permissions` — it will hang waiting for user input.

## MANDATORY: Sandboxing

`--dangerously-skip-permissions` MUST only be used with sandboxing enabled. Sandboxing is NOT a CLI flag — it is configured via `settings.json` or the `/sandbox` command inside Claude Code. It provides OS-level filesystem and network isolation (Seatbelt on macOS, bubblewrap on Linux).

Ensure sandboxing is enabled in the environment where headless scripts run:

```json
{
  "sandbox": {
    "enabled": true
  }
}
```

Without sandboxing, `--dangerously-skip-permissions` gives Claude unrestricted access to the filesystem and network, which is unsafe.

### `SKIP_SANDBOX_CHECK` escape hatch

`scripts/claude-stream.sh` enforces a sandbox check before running headless Claude. Setting `SKIP_SANDBOX_CHECK=1` bypasses this check and allows execution without sandbox verification. **Do not use this in production** — it exists only for local debugging. If the sandbox check fails, fix the sandbox configuration instead of bypassing it.

## MANDATORY: Destructive Actions Require User Consent

Any destructive or non-reversible action MUST require explicit user consent before proceeding. This includes but is not limited to:
- Deleting remote branches
- Closing or deleting pull requests
- Force-pushing
- Dropping or resetting data

Never perform these actions automatically in scripts or API endpoints. Always prompt the user for confirmation first.

### Dashboard UI Confirmation Dialogs

Destructive and final UI actions MUST show a `window.confirm()` dialog with a clear description of what will happen:
- **Restart**: "Close the PR, delete the branch, and re-assess from scratch. Continue?"
- **Dismiss**: "Clean up the worktree and stop tracking this ticket. Continue?"
- **Archive**: "Mark this ticket as completed. Continue?"

## MANDATORY: No Silent Exception Swallowing

Never use `catch { /* best effort */ }` or similar patterns that silently swallow exceptions. All catch blocks MUST log the error with `console.error` so failures are visible in the dashboard logs. Silent catches hide bugs and make debugging impossible.

## Code Quality: Avoid Duplication

When adding new code, reuse existing helpers instead of duplicating logic. Key helpers to know about:

- **Route helpers** (`lib/route-helpers.ts`): Use `parseTicketRequest(req)` for the standard id-validation + ticket-lookup boilerplate. Use `fetchIssueOrError(repo, issueNumber)` instead of wrapping `fetchIssue` in a try/catch that returns a NextResponse.
- **GitHub comment helpers** (`lib/github.ts`): Use `safePostComment`, `safeUpdateComment`, and `postOrUpdateComment` instead of wrapping `postIssueComment`/`updateIssueComment` in try/catch blocks. Use `feedbackCommentBody()` to build the standard feedback comment body.
- **Worktree cleanup** (`lib/runner.ts`): Use `cleanupWorktree()` instead of inlining `runScript("restart-ticket.sh", ...)` with a try/catch.
- **Assessment helpers** (`lib/assessment.ts`): Use `assessmentScriptArgs(issue)` to build args for `assess-ticket.sh`. Use `validateAssessmentStatus(assessment)` instead of inlining the status check. `formatAssessmentSummary` and `formatAssessmentComment` share a common `formatAssessmentBody` builder — extend that if new sections are needed.
- **Planning helpers** (`lib/planning.ts`): Use `formatScriptErrorDetail(result)` to format script stderr/stdout/exitCode into a readable error string.

Before writing a new helper, check the `lib/` directory for existing utilities. When a pattern appears in two or more places, extract it into a shared helper.

## Database Schema Management (Drizzle ORM)

The database schema is defined in `dashboard/src/lib/schema.ts` using Drizzle ORM. All queries in `dashboard/src/lib/db.ts` use Drizzle's type-safe query builder — never write raw SQL with `prepare()` or `exec()`.

To make schema changes:

```bash
# 1. Edit dashboard/src/lib/schema.ts
# 2. Generate a migration:
cd dashboard && npx drizzle-kit generate --name=description-of-change
# 3. Restart the dashboard — migrations apply automatically on startup
```

Never modify migration files in `dashboard/drizzle/` after they have been applied to `automation.db`. Never delete `automation.db` — it contains production data.
