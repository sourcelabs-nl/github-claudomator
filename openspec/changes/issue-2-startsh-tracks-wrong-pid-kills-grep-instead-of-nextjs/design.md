## Context

`start.sh` launches the Next.js dev server via a pipeline: `npx next dev 2>&1 | grep --line-buffered -v -E '...' >> "$LOG_FILE" &`. In bash, `$!` captures the PID of the last command in a pipeline — in this case `grep`, not `npx next dev`. When `stop.sh` kills this PID, it only kills the `grep` filter, leaving Next.js as an orphan. The port 3000 fallback in `stop.sh` partially mitigates this but is unreliable.

## Goals / Non-Goals

**Goals:**
- Ensure `$!` captures the PID of the actual Next.js process
- Make `stop.sh` reliably terminate the Next.js server via PID-based kill

**Non-Goals:**
- Filtering HTTP request logs from `dashboard.log` — this was cosmetic and is acceptable to lose
- Changing the port configuration or parameterizing it
- Modifying `stop.sh` logic — it already works correctly once given the right PID

## Decisions

### Remove the pipe to grep

Replace `npx next dev 2>&1 | grep ... >> "$LOG_FILE" &` with `npx next dev >> "$LOG_FILE" 2>&1 &`.

**Rationale**: This is the simplest fix. Without a pipe, `$!` captures the PID of `npx next dev` directly. The grep filter only removed HTTP request lines (GET, POST, etc.) from the log — a cosmetic concern that does not justify the broken process lifecycle.

**Alternatives considered**:
- `set -o pipefail` + `PIPESTATUS`: Does not help — `$!` still returns the last pipeline component's PID regardless of pipefail.
- Subshell with exec: `(exec npx next dev) >> "$LOG_FILE" 2>&1 &` — adds complexity for no benefit since the direct approach already works.
- `$BASHPID` or `/proc` inspection: Non-portable and overly complex for a two-line fix.

### Fix the misleading comment

The current comment says "Use exec in subshell so the PID file tracks the actual next process" but no exec or subshell is used. Replace with an accurate description.

## Risks / Trade-offs

- [Larger log files] → HTTP request lines will now appear in `dashboard.log`. Acceptable since logs are overwritten on each start and the dashboard has its own structured logging via `ticket_logs`.
- [No risk to stop.sh] → `stop.sh` already handles process group kill and port fallback; it just needs the correct PID, which this fix provides.
