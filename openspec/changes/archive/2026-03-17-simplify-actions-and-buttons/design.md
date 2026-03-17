## Context

The dashboard currently has overlapping actions spread across inline buttons and menus. "Provide Feedback", "Re-assess", "Re-implement" all do variations of the same thing (give Claude instructions and re-run). The `rejected` state is redundant with `dismissed`. Users can't predict what happens when they click a button.

The frontend is a single-file React app (`page.tsx`, ~1800 lines) with two separate dialog components (`ImplementDialog` and `FeedbackDialog`) that handle overlapping use cases.

## Goals / Non-Goals

**Goals:**
- Every action has one obvious, predictable outcome
- "Instruct" becomes the single way to give Claude instructions and re-run the current phase
- The menu contains only corrective/administrative actions, consistent across states
- All destructive/final actions require confirmation with a clear description of consequences
- Remove the `rejected` state — assessment rejections land in `assessed` with a reason

**Non-Goals:**
- Redesigning the overall dashboard layout or ticket list
- Changing the pipeline scripts or how Claude processes instructions
- Adding new pipeline stages or states
- Changing the log panel, notification system, or detail panel content

## Decisions

### 1. Unified InstructDialog replaces FeedbackDialog's free-form mode and ImplementDialog's re-run modes

The current `FeedbackDialog` handles two distinct flows: answering questions (carousel) and giving free-form guidance. The `ImplementDialog` handles implementation approval, retry, and re-implement — all with optional instructions.

**Decision**: Create a single `InstructDialog` component that:
- Has a required instructions textarea (not optional — if you're instructing, you have something to say)
- Shows a "Claude will: {action}" line that explains the consequence based on ticket state
- Calls the appropriate API endpoint based on state

The `ImplementDialog` remains but is simplified — it only handles the forward "Implement" action with optional instructions. The `FeedbackDialog` is renamed to `AnswerQuestionsDialog` and only handles the question carousel flow.

**Why not merge everything into one dialog?** The question carousel (needs_clarification) is fundamentally different UX from free-form instructions. And the "Implement" dialog is a forward action, not a re-run. Keeping them separate avoids a complex multi-mode component.

### 2. Map Instruct to existing API endpoints based on state

Rather than creating a new `/api/instruct` endpoint, the InstructDialog routes to existing endpoints:

| State | API endpoint | Action |
|-------|-------------|--------|
| assessed | `/api/reassess` | Re-assesses with instructions as feedback |
| plan_ready | `/api/retry` | Re-plans with instructions |
| implemented | `/api/retry` | Re-implements with instructions |
| blocked | `/api/retry` | Retries failed stage with instructions |

**Why reuse endpoints?** The backend logic already handles these flows. Adding a new endpoint would duplicate routing logic. The Instruct concept is a UI simplification, not a backend change.

### 3. Remove `rejected` state from the state machine

Assessment-driven rejections will set the ticket to `assessed` state and store the rejection reason in `assessment_summary`. The UI displays this prominently (e.g. with a warning badge). The user can then Instruct ("this is actually valid because..."), Dismiss, or even proceed to Plan/Implement.

**Migration**: Existing tickets in `rejected` state will be treated as `assessed` on the frontend. No database migration needed — the backend can map `rejected` → `assessed` at read time, or we simply update them in the DB.

### 4. Confirmation dialogs for destructive/final actions

All three actions that end or reset a ticket's lifecycle require confirmation:
- **Restart**: "Close the PR, delete the branch, and re-assess from scratch. Continue?"
- **Dismiss**: "Clean up the worktree and stop tracking this ticket. Continue?"
- **Archive**: "Mark this ticket as completed. Continue?"

These use `window.confirm()` for simplicity — no need for custom modal components.

### 5. Remove `/api/reject` endpoint

The reject endpoint and its handler become dead code. Remove the route entirely.

## Risks / Trade-offs

- **[Risk] Existing `rejected` tickets in the database** → Mitigation: Add a one-time state migration in the API (map `rejected` to `assessed` when reading tickets) or update them at startup. Low risk since this is a small, single-user tool.
- **[Risk] Instruct requires instructions but user might want a no-instruction re-run** → Mitigation: This is intentional. If you want to re-run without instructions, that's what Restart is for (full reset) or the forward action buttons (Plan/Implement). The point of Instruct is that you have something to say.
- **[Trade-off] Three dialog components instead of one** → Simpler individual components vs. one complex multi-mode dialog. Given the distinct UX needs (carousel vs. textarea vs. textarea+forward), separate components are clearer.
