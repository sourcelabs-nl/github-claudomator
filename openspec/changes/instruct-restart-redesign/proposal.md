## Why

The current "Instruct" button always restarts the current stage from scratch with user instructions baked in. There's no way to make a small in-place tweak to an existing worktree (e.g., "fix the compile error" or "rename variable X") without re-running the entire implementation pipeline. Additionally, the current button layout mixes forward actions with backward/corrective actions, making it unclear which action to take next.

## What Changes

- **New in-place Instruct action**: Add a new `/api/instruct` endpoint and `instruct-ticket.sh` script that runs a Claude instruction directly on the existing worktree without restarting the stage. Available on `implemented` and `blocked` (when failed during implement) states.
- **Rename current Instruct to "Restart \<Stage\>"**: The existing instruct behavior (restart stage with instruction) becomes "Restart Assess", "Restart Plan", or "Restart Implement" — moved to the `[...]` overflow menu.
- **Rename full-reset "Restart" to "Reset"**: The existing full-reset action (wipe everything, back to `queued`) is renamed to "Reset" in the overflow menu to avoid naming collision.
- **Reorganize button layout**: Primary (forward) actions are promoted to inline buttons; backward/corrective actions move to the `[...]` overflow menu.
  - `assessed`: `[Plan] [Implement] [...]` (Restart Assess, Reset, Dismiss in menu)
  - `plan_ready`: `[Review Plan] [Implement] [...]` (Restart Plan, Reset, Dismiss in menu)
  - `implemented`: `[Review PR] [Instruct] [Archive] [...]` (Restart Implement, Reset, Dismiss in menu)
  - `blocked` (impl): `[Restart <Stage>] [Instruct] [...]` (Reset, Dismiss in menu)
  - `blocked` (non-impl): `[Restart <Stage>] [...]` (Reset, Dismiss in menu)
- **Log visibility for instructions**: Both Instruct and Restart \<Stage\> log a clear header showing the instruction text and mode (in-place vs restart) in the ticket log output.

## Capabilities

### New Capabilities
- `instruct-in-place`: In-place instruction execution on existing worktree — new API endpoint, script, and UI flow

### Modified Capabilities
- `instruct-action`: Replace single Instruct button with split Instruct (in-place) + Restart \<Stage\> (restart with instruction) actions; reorganize button layout with overflow menu
- `dashboard`: Rename "Restart" to "Reset" in overflow menu; update button layout for all states

## Impact

- **UI (`dashboard/src/app/page.tsx`)**: `renderTicketActions()` — major reorganization of inline buttons vs menu items; `InstructDialog` updated; `getTicketMenuItems()` updated with Restart \<Stage\> items and Reset rename
- **API routes**: New `/api/instruct` endpoint for in-place execution
- **Scripts**: New `scripts/instruct-ticket.sh` — lightweight script that runs Claude in existing worktree without structured output expectations
- **Existing routes**: `/api/retry` still used by "Restart \<Stage\>" actions (renamed but same behavior)
- **Specs**: `instruct-action` spec and `dashboard` spec updated to reflect new layout
