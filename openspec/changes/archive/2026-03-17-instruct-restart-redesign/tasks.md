## 1. In-place instruct script

- [x] 1.1 Create `scripts/instruct-ticket.sh` — lightweight script that cd's into existing worktree, runs Claude with the instruction, commits, and pushes. No worktree recreation, no rebase, no quality check preamble. Return JSON with status/summary.
- [x] 1.2 Validate worktree exists and exit with error JSON if missing

## 2. In-place instruct API endpoint

- [x] 2.1 Create `/api/instruct/route.ts` — accept `{ id, instructions }`, validate state is `implemented` or `blocked` (with impl progress), transition to `implementing`, run `instruct-ticket.sh`, process result back to `implemented`
- [x] 2.2 Log instruction as timestamped stage divider via `appendStageDivider()` with format `Instruct: "<instruction>"`

## 3. UI: Reorganize button layout

- [x] 3.1 Update `renderTicketActions()` for `assessed` state — inline: Plan, Implement only (remove Instruct button)
- [x] 3.2 Update `renderTicketActions()` for `plan_ready` state — inline: Review Plan, Implement only (remove Instruct button)
- [x] 3.3 Update `renderTicketActions()` for `implemented` state — inline: Review PR, Instruct, Archive (keep Instruct but rewire to `/api/instruct`)
- [x] 3.4 Update `renderTicketActions()` for `blocked` state — inline: Restart \<Stage\> button (replaces Retry), plus Instruct if ticket has impl progress
- [x] 3.5 Remove old `instructBtn` variable that was shared across all states; create new Instruct button specific to implemented/blocked

## 4. UI: Overflow menu reorganization

- [x] 4.1 Rename "Restart" to "Reset" in `getTicketMenuItems()` — same behavior, new label
- [x] 4.2 Add "Restart Assess" menu item for `assessed` state — opens dialog, routes to `/api/reassess`
- [x] 4.3 Add "Restart Plan" menu item for `plan_ready` state — opens dialog, routes to `/api/retry`
- [x] 4.4 Add "Restart Implement" menu item for `implemented` state — opens dialog, routes to `/api/retry`
- [x] 4.5 Add "Restart \<Stage\>" menu item for `blocked` state — infer stage from ticket data, opens dialog, routes to `/api/retry` or `/api/reassess`

## 5. UI: Dialog updates

- [x] 5.1 Update `InstructDialog` to support two modes: in-place instruct (title: "Instruct Claude", consequence: "run this instruction on the current PR") and restart (title: "Restart \<Stage\>", consequence: "discard current work and re-\<stage\> from scratch")
- [x] 5.2 Update `handleInstruct()` to route in-place instructions to `/api/instruct` instead of `/api/reassess` or `/api/retry`
- [x] 5.3 Add state + handler for restart dialog triggered from overflow menu items (e.g., `restartDialogTicket` with stage info)

## 6. Logging updates

- [x] 6.1 Update retry/reassess routes to log instruction in stage divider format: `Restart <Stage>: "<instruction>"` when instructions are provided
