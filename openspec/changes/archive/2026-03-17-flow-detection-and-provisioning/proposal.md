## Why

The pipeline has two implementation paths — Direct (straight to implementation) and OpenSpec (plan, review, implement, verify) — but nothing checks whether the target repo actually supports OpenSpec. When a user clicks "Plan" on a ticket for a non-OpenSpec repo, the pipeline silently fails because the `/opsx:*` commands don't exist in the worktree. Additionally, the UI conflates complexity with flow selection, making it unclear which path will actually be used.

## What Changes

- **Auto-detect OpenSpec availability during scan**: Check if `openspec/` exists in the target repo root. Store the result as `openspec_available` on each ticket.
- **Always provision OpenSpec skills into worktrees**: Copy `.claude/skills/openspec-*/` from the automation repo into the worktree before running the OpenSpec flow. This is needed because `.claude/` is typically gitignored in target repos, so skills are never committed.
- **Opt-in provisioning for non-OpenSpec repos**: When a user clicks "Plan" on a complex ticket in a non-OpenSpec repo, show a confirm dialog explaining that OpenSpec will be provisioned into the worktree. If they decline, they stay on Direct flow.
- **Switch pipeline scripts from commands to skills**: Change invocations from `/opsx:ff`, `/opsx:apply`, `/opsx:verify`, `/opsx:archive` to `/openspec-ff-change`, `/openspec-apply-change`, `/openspec-verify-change`, `/openspec-archive-change`.
- **Show flow indicator in the dashboard UI**: Replace the ambiguous complexity badge with a clear flow indicator ("Direct" or "OpenSpec") plus complexity as secondary context. Conditionally show/hide the Plan button based on the flow matrix:

  |            | OpenSpec: YES        | OpenSpec: NO         |
  |------------|----------------------|----------------------|
  | Simple     | Direct (rec.), OpenSpec available | Direct (only) |
  | Complex    | OpenSpec (rec.), Direct available | Direct (rec.), OpenSpec (opt-in) |

## Capabilities

### New Capabilities
- `flow-detection`: Auto-detection of OpenSpec availability during scan, per-ticket storage, and skill provisioning into worktrees before OpenSpec flow execution.

### Modified Capabilities
- `dashboard`: Flow indicator (Direct/OpenSpec) replaces complexity badge, conditional Plan button visibility, opt-in confirm dialog for non-OpenSpec repos.
- `pipeline-orchestration`: Pipeline scripts switch from `/opsx:*` command invocations to `/openspec-*-change` skill invocations.
- `ticket-fetching`: Scan route checks for `openspec/` directory in target repo and stores `openspec_available` on tickets.

## Impact

- **Database** (`dashboard/src/lib/db.ts`): New `openspec_available` column on tickets table (boolean-like TEXT, migration for existing DBs).
- **Scan route** (`dashboard/src/app/api/scan/route.ts`): Add `openspec/` directory check after repo clone/update, pass result to `upsertTicket`/`updateTicketState`.
- **Dashboard UI** (`dashboard/src/app/page.tsx`): Refactor complexity badge to flow indicator, conditional Plan button rendering, new confirm dialog for opt-in provisioning.
- **Pipeline scripts** (`scripts/plan-ticket.sh`, `scripts/implement-ticket.sh`): Add skill provisioning step (copy `.claude/skills/openspec-*/` into worktree), change `/opsx:*` invocations to `/openspec-*-change`.
- **Approve route** (`dashboard/src/app/api/approve/route.ts` or equivalent): Pass `openspec_available` context so provisioning decision can be made.
