## Why

`start.sh` pipes `npx next dev` through `grep` to filter HTTP request logs, which causes `$!` to capture the PID of `grep` instead of the Next.js process. When `stop.sh` kills this PID, it only kills `grep` — the Next.js server becomes an orphan process that can only be cleaned up by the port 3000 fallback.

## What Changes

- Remove the pipe to `grep` in `start.sh` so that `npx next dev` runs directly as a background process, making `$!` capture the correct PID
- Update the misleading comment about exec/subshell to accurately describe the new approach
- HTTP request log filtering (GET, POST, etc.) is removed — this was cosmetic and not essential

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `pipeline-orchestration`: The "Start and stop scripts" requirement's behavior changes — `start.sh` must track the actual Next.js process PID instead of a grep filter's PID

## Impact

- `start.sh` — output redirection rewritten, comment updated
- `stop.sh` — no code changes needed, but its PID-based kill now correctly targets Next.js
- `dashboard.log` — will now include unfiltered HTTP request lines (GET, POST, etc.)
