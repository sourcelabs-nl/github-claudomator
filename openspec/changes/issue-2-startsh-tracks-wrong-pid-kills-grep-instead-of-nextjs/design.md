## Context

`start.sh` launches the Next.js dashboard via a pipeline: `npx next dev --port "$PORT" 2>&1 | grep --line-buffered -v -E '...' >> "$LOG_FILE" &`. In bash, `$!` captures the PID of the last command in a pipeline — in this case `grep`, not `npx next dev`. When `stop.sh` reads the PID file and kills the process, it only terminates `grep`, leaving the Next.js server running as an orphan. The port-based fallback in `stop.sh` partially mitigates this but is unreliable.

## Goals / Non-Goals

**Goals:**
- Ensure `$!` captures the PID of the actual Next.js dev server process
- Ensure `stop.sh` can reliably terminate the Next.js process via the PID file

**Non-Goals:**
- Filtering HTTP request logs from `dashboard.log` — this was cosmetic and is intentionally removed
- Modifying `stop.sh` — it already handles PID-based and port-based termination correctly
- Changing the `--port` flag behavior (already correct from issue #3)

## Decisions

**Decision: Remove the grep pipeline, redirect output directly to the log file**

Replace:
```bash
npx next dev --port "$PORT" 2>&1 | grep --line-buffered -v -E '^ *(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) /' >> "$LOG_FILE" &
```

With:
```bash
npx next dev --port "$PORT" >> "$LOG_FILE" 2>&1 &
```

Rationale: This is the simplest fix that directly addresses the root cause. By removing the pipeline, `$!` captures the PID of `npx next dev` (which becomes the Next.js process). Alternative approaches like `$PIPESTATUS`, `set -o pipefail` with process substitution, or subshell `exec` wrappers all add complexity for no benefit since the grep filtering is not essential.

**Decision: Fix the misleading comment**

The existing comment says "Use exec in subshell so the PID file tracks the actual next process" but no exec or subshell is used. Replace with an accurate description of the approach.

## Risks / Trade-offs

- **[Trade-off] Log verbosity increases** → `dashboard.log` will now include HTTP request lines (GET, POST, etc.) from the Next.js dev server. This is cosmetic log output only and does not affect functionality. If filtering is needed in the future, it can be done at the log viewer level rather than at the source.
- **[Risk] `npx` wrapping** → `$!` captures the PID of `npx`, which may spawn a child `node` process. However, `stop.sh` already uses `pkill -P` to kill child processes, so this is handled.
