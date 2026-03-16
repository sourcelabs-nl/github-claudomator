## Why

`start.sh` is the canonical entry point for starting the dashboard (per CLAUDE.md), but it runs `npx next dev` without ensuring npm dependencies are installed. On a fresh checkout where `node_modules/` doesn't exist, the dashboard fails to start. This breaks the first-run experience.

## What Changes

- Add a dependency check block to `start.sh` between the `cd "$SCRIPT_DIR/dashboard"` line and the `npx next dev` invocation
- The check installs dependencies only when `node_modules/` is missing or `package.json` has changed since the last install
- Uses `npm install --no-audit --no-fund` for clean, fast output

## Capabilities

### New Capabilities

_None — this is a bug fix to existing infrastructure, not a new capability._

### Modified Capabilities

_None — no spec-level behavior changes. The dashboard capability requirements remain the same; this fix ensures the startup script works correctly on fresh checkouts._

## Impact

- **Code**: `start.sh` (project root) — adding ~5 lines of bash for the dependency check
- **Dependencies**: No new dependencies; uses existing npm/node_modules infrastructure
- **Systems**: Dashboard startup flow — adds a conditional `npm install` step that only runs when needed, so subsequent starts remain fast
