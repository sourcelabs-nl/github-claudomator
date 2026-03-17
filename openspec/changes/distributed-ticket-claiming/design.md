## Context

The Claudomator pipeline currently auto-assesses all tickets from the GitHub project board's Ready column on each scan. Each instance has its own local SQLite database and in-memory process tracker, with no shared state between instances. When multiple Claudomator instances target the same project board, they race to assess the same tickets — causing duplicate comments, wasted API credits, and conflicting state.

The system needs a coordination mechanism that works without shared infrastructure (no shared database, no Redis, no message queue). GitHub itself is the only shared state available to all instances.

## Goals / Non-Goals

**Goals:**
- Prevent multiple instances from assessing the same ticket
- Give teams visibility into all available tickets before committing to work
- Use GitHub as the coordination layer (zero additional infrastructure)
- Make claiming explicit (human-in-the-loop) rather than automatic

**Non-Goals:**
- Protecting planning/implementation from cross-instance races (these are user-triggered and low-risk)
- Real-time sync between dashboard instances (each polls independently)
- Showing which specific instance claimed a ticket eagerly (lazy fetch on demand)
- Supporting automatic/scheduled claiming (always human-triggered)

## Decisions

### 1. GitHub comments as distributed claim mechanism

**Decision**: Use GitHub issue comments as a distributed lock. On claim, the instance posts a comment with a machine-readable marker, waits 3 seconds, then verifies it posted the earliest claim comment. The loser deletes their comment.

**Alternatives considered**:
- **GitHub labels**: Not atomic — two instances can both check "no label" and both add one.
- **GitHub issue assignment**: Closer to atomic but doesn't carry instance identity well and doesn't have a natural conflict-resolution mechanism.
- **Move-on-project-board**: Moving out of Ready is nearly atomic but still has a narrow race window and doesn't provide a tiebreaker.
- **Shared database (Postgres/Redis)**: Works but adds infrastructure we want to avoid.

**Why comments**: Comment IDs are sequential and immutable — the lowest ID always wins. The 3-second wait window handles API propagation delay. The HTML comment marker (`<!-- claudomator-claim:INSTANCE_ID:TIMESTAMP -->`) is invisible to humans but machine-parseable.

### 2. Explicit claiming over auto-assessment

**Decision**: Scan imports tickets as `ready` (display-only). Users explicitly click [Claim] to start assessment. No auto-assessment on scan.

**Alternatives considered**:
- **Keep auto-assess with claim guard**: Scan still auto-assesses but checks for claims first. Rejected because it defeats the purpose — multiple instances would still race on the claim step automatically.
- **First-instance-wins auto-claim**: Scan auto-claims with the comment protocol. Rejected because it removes human judgment about which instance should handle which ticket.

**Why explicit**: Gives teams visibility and control. Multiple instances see the same Ready tickets and humans decide who works on what. The claim protocol is a safety net for the rare case of simultaneous clicks, not the primary coordination mechanism.

### 3. Claim comment repurposed as assessment comment

**Decision**: The claim comment posted during the claim protocol is updated in-place to become the assessment comment when assessment completes. One comment, two phases.

**Why**: Avoids comment clutter on the issue. The claim comment initially shows "Claimed by instance-X — assessing..." and is later updated to the full assessment result. The `assessment_comment_id` in the database points to this same comment.

### 4. Reactive unavailability detection (option B)

**Decision**: When a `ready` ticket disappears from the Ready column on the next scan, mark it `unavailable` immediately without fetching who claimed it. The claimant info is only fetched lazily if a user tries to interact with the ticket.

**Alternatives considered**:
- **Proactive detection**: Fetch comments for every disappeared ticket to find the claimant. Rejected due to extra API calls per scan cycle.

**Why reactive**: Minimizes GitHub API usage. The ticket disappearing from Ready is sufficient signal — the "who" is rarely needed and can be fetched on demand.

### 5. Instance identity via config.yaml

**Decision**: Add a required `instance_id` string field to `config.yaml`. This is used in claim comments, GitHub assignments, and UI display.

**Alternatives considered**:
- **Hostname**: Automatic but cryptic and not human-friendly.
- **Auto-generated UUID**: Unique but meaningless to humans.

**Why config**: Human-readable, explicit, and controllable. Teams name their instances meaningfully (e.g., `"team-a"`, `"prod-1"`).

### 6. `ready` and `unavailable` as new states

**Decision**: Add `ready` (imported, not yet claimed) and `unavailable` (disappeared from Ready column) as new ticket states. Replace `queued` as the initial import state with `ready`.

**Why**: `ready` clearly communicates "visible but not yet being worked on". `unavailable` is a terminal-ish state for tickets taken by other instances or removed from the board. The existing `queued` state implied "about to be auto-assessed" which no longer applies.

## Risks / Trade-offs

**[Risk] 3-second claim window adds latency** → Acceptable tradeoff. Claiming is a human-triggered action, not a hot path. 3 seconds is barely noticeable in context.

**[Risk] GitHub API rate limits from claim comments** → Low risk. Each claim is 2-3 API calls (post, fetch, maybe delete). Claims are human-triggered and infrequent. Well within the 5000 req/hour limit.

**[Risk] Stale claims from crashed instances** → Mitigated by the existing recovery mechanism (10-min timeout). The ticket is moved to In Progress on the project board, so it won't appear as Ready for other instances. A human can manually move it back if needed.

**[Risk] Comment protocol not perfectly atomic** → The 3-second window makes collisions extremely unlikely for human-triggered actions. In the worst case, both instances proceed — the duplicate assessment is wasteful but not harmful (same ticket, same result, one extra comment).

**[Trade-off] No eager claimant display** → Unavailable tickets show "Taken" without saying who. Acceptable since the info is rarely needed and can be fetched on click/hover.

**[Trade-off] Breaking change to `queued` state** → Existing tickets in `queued` state need migration. A Drizzle migration will update `queued` → `ready`.
