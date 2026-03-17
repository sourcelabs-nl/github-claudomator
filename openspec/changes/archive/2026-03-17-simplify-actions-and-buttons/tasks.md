## 1. Remove rejected state and reject action

- [x] 1.1 Remove `/api/reject` route directory
- [x] 1.2 Remove `rejected` from `STATE_BADGES` and `STATE_SORT_ORDER` in `page.tsx`
- [x] 1.3 Update assessment logic (`dashboard/src/lib/assessment.ts`) to set rejected tickets to `assessed` state with rejection reason in assessment summary
- [x] 1.4 Update `scripts/assess-ticket.sh` to output `assessed` state instead of `rejected` for invalid bug reports
- [x] 1.5 Add migration: update existing `rejected` tickets to `assessed` state (in ticket read logic or startup)

## 2. Create InstructDialog component

- [x] 2.1 Create `InstructDialog` component in `page.tsx` with required instructions textarea and "Claude will:" consequence line
- [x] 2.2 Add state-to-consequence mapping (assessed → "re-assess", plan_ready → "re-plan", implemented → "re-implement", blocked → "retry from where it failed")
- [x] 2.3 Add state-to-API routing (assessed → `/api/reassess`, plan_ready/implemented/blocked → `/api/retry`)
- [x] 2.4 Wire up Instruct button state and dialog open/close

## 3. Refactor inline buttons (renderTicketActions)

- [x] 3.1 Add [Instruct] inline button for `assessed`, `plan_ready`, `implemented`, and `blocked` states
- [x] 3.2 Rename "Provide Feedback" button on `needs_clarification` to "Answer Questions"
- [x] 3.3 Keep [Plan], [Implement], [Review PR], [Archive], [Retry], [Interrupt] as-is

## 4. Simplify ticket menu (getTicketMenuItems)

- [x] 4.1 Remove "Provide Feedback" from menu
- [x] 4.2 Remove "Re-assess" from menu
- [x] 4.3 Remove "Re-implement" from menu
- [x] 4.4 Remove "Reject" from menu
- [x] 4.5 Rename "Sync with GitHub" to "Refresh from GitHub"
- [x] 4.6 Ensure menu shows only: Restart (where applicable), Dismiss, Refresh from GitHub

## 5. Add confirmation dialogs for destructive/final actions

- [x] 5.1 Add confirmation to Archive: "Mark this ticket as completed. Continue?"
- [x] 5.2 Update confirmation message for Dismiss: "Clean up the worktree and stop tracking this ticket. Continue?"
- [x] 5.3 Update confirmation message for Restart: "Close the PR, delete the branch, and re-assess from scratch. Continue?"

## 6. Clean up removed components and code

- [x] 6.1 Remove `FeedbackDialog` free-form guidance mode (keep only question carousel as `AnswerQuestionsDialog`)
- [x] 6.2 Remove "Comment Only" button from the answer questions dialog
- [x] 6.3 Remove `handleReject` function
- [x] 6.4 Remove `handleFeedbackOnly` function
- [x] 6.5 Update status line text for `needs_clarification` to reference "Answer Questions" instead of "Provide Feedback"

## 7. Update CLAUDE.md

- [x] 7.1 Add rule that destructive UI actions (Restart, Dismiss, Archive) must always show confirmation dialogs with consequence descriptions
