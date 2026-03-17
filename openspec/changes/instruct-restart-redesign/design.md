## Context

The dashboard currently has a single "Instruct" button on completion and blocked states that always restarts the current stage with user instructions. The "Restart" menu item performs a full reset (close PR, delete branch, back to `queued`). The button layout mixes forward actions (Plan, Implement) with backward actions (Instruct) inline, and corrective actions (Restart, Dismiss) in the overflow menu.

Users want to make small tweaks to implemented PRs (fix a typo, add a test) without re-running the entire implementation pipeline.

## Goals / Non-Goals

**Goals:**
- Add an in-place instruction capability that runs Claude on an existing worktree without restarting the stage
- Make the button layout clearly communicate the "happy path" (forward actions inline, backward actions in menu)
- Disambiguate naming: "Instruct" = in-place, "Restart \<Stage\>" = redo stage, "Reset" = full wipe

**Non-Goals:**
- Changing the pipeline scripts for assess/plan/implement
- Adding new ticket states (reuse `implementing` for in-progress instruct)
- Modifying how the existing retry/reassess endpoints work

## Decisions

### 1. New `/api/instruct` endpoint + `instruct-ticket.sh` script

The in-place instruct action needs its own endpoint and script because the existing `/api/retry` always restarts from scratch (recreates worktree, rebases, runs full pipeline). The new script:
- `cd`s into the existing worktree (no recreation)
- Runs Claude with just the user's instruction (no structured OpenSpec flow, no quality check preamble)
- Commits and pushes any changes
- Returns to `implemented` state

**Alternative considered**: Reusing `/api/retry` with a `mode: "in-place"` flag. Rejected because the retry logic is deeply coupled to stage restarts (worktree recreation, rebase, full prompt construction). A separate endpoint is cleaner.

### 2. Reuse `implementing` state for in-place instruct

While an in-place instruction runs, the ticket transitions to `implementing` so the UI shows progress (spinner, live log indicator). On completion it returns to `implemented`. No new state needed.

### 3. Button layout reorganization via `getTicketMenuItems()` + `renderTicketActions()`

The "Restart \<Stage\>" items move into `getTicketMenuItems()` (overflow menu). Each opens the existing dialog pattern (textarea + consequence text) but routes to `/api/retry` or `/api/reassess`. The overflow menu already supports onClick handlers that open dialogs.

However, the current `TicketMenu` only supports direct actions (click → execute). "Restart \<Stage\>" needs to open a dialog first. We'll handle this by setting state (e.g., `setRestartDialogTicket({ ticket, stage })`) from the menu onClick, which triggers a dialog. This pattern already exists for other actions.

### 4. Log header for instruction visibility

Both `/api/instruct` and the Restart \<Stage\> flow call `appendStageDivider()` with the instruction text. The divider format:

```
--- [2026-03-17 10:30:00] Instruct: "Add error handling to webhook" ---
--- [2026-03-17 10:30:00] Restart Implement: "Use retry pattern instead" ---
```

This uses the existing timestamped divider format that the log formatter already styles in cyan bold.

### 5. Instruct on blocked state: only when worktree exists

Instruct (in-place) shows on `blocked` only when the failure was during implementation (ticket has `pr_url` or `implementation_summary`), indicating a worktree likely exists. The script validates the worktree exists and returns an error if not.

## Risks / Trade-offs

- **[Risk] Worktree may be in dirty state when instruct runs** → The script does NOT run `git checkout -- .` or `git clean -fd` (unlike implement-ticket.sh). This is intentional — the whole point is to work with existing state. If the worktree is corrupt, the user can use "Restart Implement" instead.
- **[Risk] In-place instruct doesn't run quality checks** → Acceptable trade-off. The user is making a targeted tweak, not a full implementation. They can see the result in the PR diff.
- **[Risk] Menu items that open dialogs are a new pattern** → Low risk. The onClick handler just sets React state, same as inline buttons do today. The dialog renders based on that state.
