## Context

`start.sh` is the single entry point for starting the automation dashboard (enforced by CLAUDE.md). It currently does `cd "$SCRIPT_DIR/dashboard"` then immediately runs `npx next dev`. On a fresh checkout, `dashboard/node_modules/` does not exist, so the Next.js dev server fails to start. This is a gap in the startup script, not an application-level issue.

## Goals / Non-Goals

**Goals:**
- Ensure `start.sh` works on a fresh checkout without manual intervention
- Keep subsequent starts fast by only installing when needed

**Non-Goals:**
- Changing the dashboard's build or dependency system
- Adding CI/CD dependency caching
- Supporting package managers other than npm

## Decisions

### Decision: Conditional npm install in start.sh

Add a dependency check block that runs `npm install` only when:
1. `node_modules/` directory is missing (fresh checkout), OR
2. `package.json` is newer than `node_modules/.package-lock.json` (dependencies changed since last install)

**Rationale**: The `node_modules/.package-lock.json` file is written by npm during install and serves as a reliable timestamp marker. Comparing it against `package.json` using bash's `-nt` (newer-than) operator avoids unnecessary installs while catching dependency updates.

**Alternative considered**: Always running `npm install` — rejected because `npm install` takes several seconds even when dependencies are up to date, which would slow down every dashboard restart.

### Decision: Use --no-audit --no-fund flags

**Rationale**: These flags suppress npm's audit vulnerability report and funding messages during install. The install happens as part of a startup script, not a deliberate dependency management action, so this output would be noise.

## Risks / Trade-offs

- **[Edge case: lockfile deleted but node_modules exists]** → If someone deletes `package-lock.json` but not `node_modules/`, the check still works because `node_modules/.package-lock.json` (npm's internal copy) is the comparison target, not the root lockfile.
- **[npm install failure blocks startup]** → If `npm install` fails (e.g., network issue), `set -euo pipefail` in `start.sh` will cause the script to exit with an error, which is the correct behavior — better to fail clearly than start with missing dependencies.
