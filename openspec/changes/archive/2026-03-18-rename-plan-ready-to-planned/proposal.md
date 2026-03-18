## Why

The `plan_ready` state breaks the naming convention used by all other terminal-per-stage states: `assessed`, `implemented`, `archived`. Renaming to `planned` makes the state machine consistent and easier to understand at a glance.

## What Changes

- **Rename `plan_ready` to `planned`** across the entire codebase: type definitions, state transitions, recovery logic, API route handlers, frontend UI (badge label, sort order, status messages, action guards), and all active OpenSpec specs
- **DB migration** (`0002_rename-plan-ready-to-planned.sql`): updates existing `plan_ready` rows in `tickets.state` and `notifications.event_type` to `planned`
- **UI label** changes from "Plan Ready" to "Planned"

## Capabilities

### Modified Capabilities

- `dashboard`: Rename `plan_ready` badge/sort/status/actions to `planned`
- `pipeline-orchestration`: Rename `plan_ready` in state enum, recovery, and valid state lists
- `ticket-implementation`: Update references to `plan_ready` state in implementation triggers
- `instruct-action`: Update overflow menu state references

## Impact

- **Type definition** (`dashboard/src/lib/db.ts`): `TicketState` union type
- **State transitions** (`dashboard/src/lib/planning.ts`): `processPlanResult` sets `planned`
- **Recovery** (`dashboard/src/lib/recovery.ts`): `recoverPlanning` and `WORKTREE_STATES`
- **API routes** (`approve/route.ts`, `retry/route.ts`): state checks and allowed states
- **Frontend** (`dashboard/src/app/page.tsx`): `STATE_BADGES`, `STATE_SORT_ORDER`, status line, action guards, menu items, filter list
- **Database** (`dashboard/drizzle/0002_rename-plan-ready-to-planned.sql`): data migration
- **Specs**: All 4 active main specs + 2 active change delta specs updated
