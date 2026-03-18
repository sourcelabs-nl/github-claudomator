## 1. Rename plan_ready to planned in source code

- [x] 1.1 Update `TicketState` union type in `dashboard/src/lib/db.ts`
- [x] 1.2 Update `processPlanResult` in `dashboard/src/lib/planning.ts`
- [x] 1.3 Update `recoverPlanning` and `WORKTREE_STATES` in `dashboard/src/lib/recovery.ts`
- [x] 1.4 Update state check in `dashboard/src/app/api/approve/route.ts`
- [x] 1.5 Update allowed states in `dashboard/src/app/api/retry/route.ts`
- [x] 1.6 Update `STATE_BADGES`, `STATE_SORT_ORDER`, status line, action guards, menu items, and filter list in `dashboard/src/app/page.tsx`

## 2. Create database migration

- [x] 2.1 Create `dashboard/drizzle/0002_rename-plan-ready-to-planned.sql` to update existing rows
- [x] 2.2 Add migration entry to `dashboard/drizzle/meta/_journal.json`
- [x] 2.3 Add snapshot file `dashboard/drizzle/meta/0002_snapshot.json`

## 3. Update documentation and specs

- [x] 3.1 Update state diagram in `README.md`
- [x] 3.2 Update 4 active main specs (`dashboard`, `pipeline-orchestration`, `instruct-action`, `ticket-implementation`)
- [x] 3.3 Update 2 active change delta specs (`distributed-ticket-claiming` dashboard + pipeline-orchestration)
