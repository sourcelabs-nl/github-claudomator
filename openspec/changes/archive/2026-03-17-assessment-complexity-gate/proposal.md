## Why

The full OpenSpec planning workflow (proposal → design → specs → tasks → implement) adds significant overhead for small, well-scoped tickets like one-line bug fixes, typo corrections, or config changes. The assessment already produces concrete implementation steps — for simple tickets, these steps are sufficient to implement directly without a planning phase. Adding a complexity classification to the assessment enables the pipeline to recommend skipping planning when it's unnecessary, while keeping the user in control of the final decision.

## What Changes

- The assessment prompt gains complexity classification criteria: heuristic rules (file count, step count, change nature, risk) with Claude judgment as fallback, defaulting to "complex" when in doubt
- Assessment JSON output adds a `complexity: "simple" | "complex"` field
- The `tickets` database table gains a `complexity` column
- The dashboard shows both "Plan" and "Implement" buttons for assessed tickets, with the complexity field informing which is visually recommended
- `/api/approve` is extended to accept tickets in `assessed` state, enabling direct implementation (state: `assessed → implementing → implemented`)
- `implement-ticket.sh` gains a conditional prompt path: when no OpenSpec artifacts exist, it uses the assessment summary + steps wrapped in a focused "implement this, don't expand scope" prompt

## Capabilities

### New Capabilities
- `assessment-complexity`: Complexity classification (simple/complex) added to the assessment phase, with heuristic criteria and Claude judgment fallback

### Modified Capabilities
- `ticket-assessment`: Assessment output gains a `complexity` field in the JSON result
- `pipeline-orchestration`: `/api/approve` accepts `assessed` state for direct implementation; state transition `assessed → implementing` added
- `ticket-implementation`: `implement-ticket.sh` supports assessment-only prompt path (no OpenSpec artifacts)
- `dashboard`: Assessed tickets show both "Plan" and "Implement" buttons with complexity-based recommendation

## Impact

- **Scripts**: `assess-ticket.sh` (prompt update), `implement-ticket.sh` (conditional prompt path)
- **API**: `/api/approve/route.ts` (accept `assessed` state), `/api/scan/route.ts` (store complexity field)
- **Database**: `db.ts` (add `complexity` column, migration)
- **Dashboard**: Ticket card component (dual buttons for assessed state, recommendation styling)
- **Specs**: Delta specs for ticket-assessment, pipeline-orchestration, ticket-implementation, dashboard
