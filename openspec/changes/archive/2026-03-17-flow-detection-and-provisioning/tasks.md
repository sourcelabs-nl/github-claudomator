## 1. Database: add openspec_available column

- [x] 1.1 Add `openspec_available` TEXT column migration in `dashboard/src/lib/db.ts` (follow existing pattern: check `PRAGMA table_info`, add if missing)
- [x] 1.2 Add `openspec_available` to the `Ticket` interface
- [x] 1.3 Add `openspec_available` support to `updateTicketState` extra parameter

## 2. Scan route: auto-detect OpenSpec availability

- [x] 2.1 In `dashboard/src/app/api/scan/route.ts`, after cloning/fetching each target repo, check if `openspec/` directory exists in `work/<repo-name>/`
- [x] 2.2 Pass `openspec_available` value to `upsertTicket` and `updateTicketInfo` for each ticket from that repo
- [x] 2.3 Update `upsertTicket` to accept and store `openspec_available`

## 3. Pipeline scripts: add skill provisioning helper

- [x] 3.1 Add `ensure_worktree_openspec_skills` helper to `scripts/common.sh` that copies `$PROJECT_ROOT/.claude/skills/openspec-*/` into `$WORKTREE_DIR/.claude/skills/`
- [x] 3.2 Call `ensure_worktree_openspec_skills` in `plan-ticket.sh` before the Claude invocation
- [x] 3.3 Call `ensure_worktree_openspec_skills` in `implement-ticket.sh` before the Claude invocation (only when DIRECT_IMPL=false)

## 4. Pipeline scripts: switch from commands to skills

- [x] 4.1 In `plan-ticket.sh`, change `/opsx:ff` to `/openspec-ff-change`
- [x] 4.2 In `implement-ticket.sh`, change `/opsx:apply` to `/openspec-apply-change`
- [x] 4.3 In `implement-ticket.sh`, change `/opsx:verify` to `/openspec-verify-change`
- [x] 4.4 In `implement-ticket.sh`, change `/opsx:archive` to `/openspec-archive-change`

## 5. Dashboard UI: flow indicator

- [x] 5.1 Replace the complexity badge in `page.tsx` with a flow indicator showing "Direct" or "OpenSpec" as primary label and complexity as secondary context
- [x] 5.2 Use lightning icon for Direct flow and document icon for OpenSpec flow

## 6. Dashboard UI: conditional Plan button

- [x] 6.1 Hide the Plan button for simple tickets in non-OpenSpec repos (`openspec_available = false` and `complexity = "simple"`)
- [x] 6.2 Show the Plan button with opt-in confirm for complex tickets in non-OpenSpec repos (`openspec_available = false` and `complexity = "complex"`)
- [x] 6.3 Emphasize the recommended action: Plan for complex+OpenSpec, Implement for all other cases
- [x] 6.4 Add warning text for complex non-OpenSpec tickets: "Planning unavailable — OpenSpec not detected in this repo"

## 7. Dashboard UI: opt-in provisioning confirm dialog

- [x] 7.1 When user clicks Plan on a ticket with `openspec_available = false`, show `window.confirm()`: "This repo doesn't have OpenSpec. Provision it into the worktree for planning? The commands won't be committed to the repo."
- [x] 7.2 If confirmed, trigger the planning pipeline normally; if cancelled, do nothing
