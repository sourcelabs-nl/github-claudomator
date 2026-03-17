## Why

Multiple Claudomator instances watching the same GitHub project board will race to assess the same tickets, causing duplicate work, duplicate GitHub comments, and wasted Claude API credits. The current pipeline auto-assesses all Ready column tickets on scan with no coordination between instances. We need a claiming mechanism so teams can see available tickets across instances but only one instance processes each ticket.

## What Changes

- **Add `instance_id` to `config.yaml`** — each Claudomator instance gets a unique identifier used in claim comments and UI display.
- **Add `ready` and `unavailable` ticket states** — tickets discovered by scan start as `ready` (visible, not yet claimed). Tickets that disappear from the Ready column transition to `unavailable`.
- **Replace auto-assessment with explicit claiming** — scan no longer triggers assessment. Instead, a [Claim] button lets the user explicitly claim a ticket, which posts a GitHub claim comment, assigns the issue, moves it to In Progress, and then starts assessment.
- **Add GitHub comment-based distributed claim protocol** — on claim, the instance posts a claim comment, waits 3 seconds, then verifies it has the earliest claim comment. Losers delete their comment and get a 409 Conflict.
- **Add `claimed_by` column to tickets table** — tracks which instance claimed a ticket.
- **Greyed-out UI for unavailable tickets** — tickets taken by another instance appear greyed out with a "Taken" label.
- **BREAKING**: The `queued` state is replaced by `ready` as the initial import state. Scan no longer auto-assesses.

## Capabilities

### New Capabilities
- `ticket-claiming`: Distributed claim protocol using GitHub comments, including the claim API endpoint, conflict resolution, GitHub issue assignment, and project board movement on claim.

### Modified Capabilities
- `ticket-fetching`: Scan imports tickets as `ready` instead of `queued`, no longer triggers auto-assessment, and marks disappeared tickets as `unavailable`.
- `dashboard`: New [Claim] button for `ready` tickets, greyed-out display for `unavailable` tickets, removal of auto-assessment on refresh.
- `pipeline-orchestration`: New `ready` and `unavailable` states in the ticket lifecycle. `queued` state replaced by `ready`. Assessment triggered by claim, not by scan.

## Impact

- **Database schema**: New `claimed_by` column on `tickets` table. New `ready` and `unavailable` states added to the state machine. `queued` state repurposed or removed.
- **Config**: New top-level `instance_id` field in `config.yaml`.
- **API routes**: New `POST /api/claim` endpoint. Modified `/api/scan` to stop auto-assessing.
- **Frontend**: Modified ticket list to show [Claim] buttons and greyed-out unavailable tickets.
- **GitHub API**: New claim comment creation/deletion, issue assignment on claim.
- **Scripts**: `assess-ticket.sh` unchanged but only triggered via claim flow, not scan.
