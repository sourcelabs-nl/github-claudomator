## Why

`start.sh` pipes `npx next dev` through `grep` to filter HTTP request logs, but `$!` captures the PID of `grep` (the last command in the pipeline) instead of the Next.js process. When `stop.sh` kills this PID, it only terminates `grep` — the Next.js dev server becomes an orphan process that must be cleaned up by the unreliable port-based fallback.

## What Changes

- Remove the `grep` pipeline from the `npx next dev` launch command in `start.sh`, redirecting output directly to the log file so `$!` captures the actual Next.js process PID
- Update the misleading comment on the launch line to accurately describe the approach
- The HTTP request log filtering (GET/POST/etc.) is removed as a trade-off — it was cosmetic and not essential

## Capabilities

### New Capabilities

_None — this is a bug fix to existing functionality._

### Modified Capabilities

- `dashboard`: The requirement "Start and stop scripts read dashboard port from config" is not changing in behavior, but the implementation of process lifecycle management in `start.sh` is being corrected so the PID file tracks the actual Next.js process. No spec-level requirement change needed.

## Impact

- **`start.sh`**: Line 22-24 modified — pipeline removed, direct redirect used, comment updated
- **`stop.sh`**: No changes needed — it already correctly kills by PID and has a port-based fallback
- **Log output**: `dashboard.log` will now include HTTP request lines (GET/POST/etc.) that were previously filtered out — this is cosmetic only
