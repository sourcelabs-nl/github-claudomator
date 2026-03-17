## 1. Configuration & Schema

- [x] 1.1 Add `instance_id` field to `config.yaml` and update config parsing (`lib/config.ts` or equivalent) to read and validate it (fail on startup if missing)
- [x] 1.2 Add `claimed_by` column (TEXT, nullable) to the `tickets` table in `schema.ts`
- [x] 1.3 Add `ready` and `unavailable` to the valid ticket states in the schema and any state-related constants
- [x] 1.4 Generate Drizzle migration for the schema changes (new column + state migration from `queued` to `ready`)

## 2. Scan & Import Changes

- [x] 2.1 Modify `/api/scan` to import new tickets as `ready` instead of `queued` and remove auto-assessment logic
- [x] 2.2 Update the auto-archive logic in scan to transition `ready` tickets that left the Ready column to `unavailable` instead of archiving
- [x] 2.3 Update the refresh button tooltip from "Import issues from GitHub" to reflect the new behavior (no auto-assessment)

## 3. Claim Protocol

- [x] 3.1 Add GitHub helper functions: `postClaimComment(repo, issueNumber, instanceId)`, `fetchClaimComments(repo, issueNumber)`, `deleteComment(repo, commentId)`
- [x] 3.2 Create `POST /api/claim` endpoint that executes the claim protocol: post claim comment → wait 3s → verify earliest → assign → move to In Progress → start assessment
- [x] 3.3 Handle claim conflict (409 response): delete own claim comment, return competing claimant info
- [x] 3.4 Add GitHub issue assignment on successful claim (best-effort with warning notification on failure)
- [x] 3.5 Move ticket to In Progress on project board during claim (reuse existing `moveProjectItem` helper)
- [x] 3.6 Update `processAssessmentResult` to update the claim comment in-place as the assessment comment (repurpose the claim comment ID as `assessment_comment_id`)
- [x] 3.7 Show authenticated GitHub username in claim comment instead of raw instance ID

## 4. Dashboard UI

- [x] 4.1 Add [Claim] button as the primary inline action for tickets in `ready` state
- [x] 4.2 Add greyed-out appearance with "Taken" label for tickets in `unavailable` state (no action buttons)
- [x] 4.3 Update ticket sort order to include `ready` (after `needs_clarification`) and `unavailable` (before `archived`)
- [x] 4.4 Update the status filter to include `ready` and `unavailable` states, with `unavailable` hidden by default
- [x] 4.5 Display `instance_id` in the dashboard header
- [x] 4.6 Add `ready` and `unavailable` state colors/badges to the status display

## 5. State Machine & Recovery

- [x] 5.1 Update state transition logic to support `ready` → `assessing` (via claim), `ready` → `unavailable`, `ready` → `dismissed`
- [x] 5.2 Update recovery logic to skip `ready` and `unavailable` tickets
- [x] 5.3 Update the ticket sort order constant and any switch/case blocks that enumerate states
- [x] 5.4 Ensure the "Reset" action on non-ready tickets resets to `ready` instead of `queued`

## 6. Cleanup & Migration

- [x] 6.1 Remove the `assessTickets()` / auto-assessment batch logic from the scan route
- [x] 6.2 Update any references to `queued` state across the codebase (sort order, filters, recovery, notifications)
- [x] 6.3 Add context menu options (Dismiss, Refresh from GitHub) for `ready` and `unavailable` tickets
