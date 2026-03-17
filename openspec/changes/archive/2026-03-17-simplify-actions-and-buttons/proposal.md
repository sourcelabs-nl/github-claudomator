## Why

The dashboard has too many overlapping actions with unclear consequences. "Provide Feedback", "Re-assess", and "Re-implement" do similar things. "Reject Plan" is redundant with "Dismiss". Users can't predict what a button will do without opening the dialog. The action surface needs to be simplified so every button has one obvious outcome.

## What Changes

- **Replace "Provide Feedback" with "Instruct"**: A single inline button on all completion states (assessed, plan_ready, implemented) and blocked. Opens a dialog where the user gives Claude instructions and triggers a re-run of the current phase. The dialog clearly states what Claude will do (e.g. "Claude will: re-assess this ticket").
- **Remove "Re-assess" menu item**: Folded into the Instruct button (on assessed state, Instruct re-assesses).
- **Remove "Re-implement" menu item**: Folded into the Instruct button (on implemented state, Instruct re-implements).
- **Remove "Reject Plan" menu item and `rejected` state**: **BREAKING** — Dismiss covers the same use case. Assessment-driven rejections now land in `assessed` state with a rejection reason displayed instead of a separate `rejected` state.
- **Remove "Comment Only" button**: Was not intentional, Instruct always triggers a re-run.
- **Rename "Provide Feedback" button on needs_clarification to "Answer Questions"**: Separate dialog with question carousel, always triggers re-assessment on submit.
- **Rename "Sync with GitHub" to "Refresh from GitHub"**: Makes the direction clear — data flows from GitHub into the dashboard.
- **Add confirmation dialogs for all destructive/final actions**: Restart, Dismiss, and Archive all require explicit user confirmation with a message explaining what will happen.
- **Simplify the menu**: Only corrective/administrative actions remain: Restart, Dismiss, Refresh from GitHub. Consistent across all non-terminal states.

## Capabilities

### New Capabilities

- `instruct-action`: The "Instruct" inline button and dialog that lets users give Claude instructions and re-run the current pipeline phase. Replaces "Provide Feedback", "Re-assess", and "Re-implement".

### Modified Capabilities

- `dashboard`: Remove "Reject Plan" action, remove `rejected` state from UI, rename "Sync with GitHub" to "Refresh from GitHub", add confirmation dialogs for Archive/Restart/Dismiss, simplify menu items, rename "Provide Feedback" to "Answer Questions" for needs_clarification state.
- `ticket-assessment`: Assessment-driven rejections now result in `assessed` state with rejection reason instead of `rejected` state.

## Impact

- **Frontend** (`dashboard/src/app/page.tsx`): Major refactor of `renderTicketActions()`, `getTicketMenuItems()`, `FeedbackDialog`, and `ImplementDialog`. New unified `InstructDialog` component. Remove `rejected` from `STATE_BADGES` and `STATE_SORT_ORDER`.
- **API routes**: Remove `/api/reject` route. Modify `/api/reassess` to accept instructions from the Instruct flow. `/api/feedback` endpoint may be removed or consolidated.
- **Assessment scripts** (`scripts/assess-ticket.sh`, `dashboard/src/lib/assessment.ts`): Change rejection outcome from `rejected` state to `assessed` state with rejection reason in assessment summary.
- **Database**: Existing tickets in `rejected` state need migration consideration (can be handled by treating them as `assessed` on read).
