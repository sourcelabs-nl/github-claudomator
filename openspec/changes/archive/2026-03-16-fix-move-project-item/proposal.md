## Why

The `moveProjectItem` function in `dashboard/src/lib/github.ts` uses raw GraphQL mutations to update ticket status on the GitHub Project board, but it silently fails in this project. The same operation works reliably using the `gh project` CLI commands in another project. Replacing the implementation fixes the broken "In progress" status update.

## What Changes

- Replace the `moveProjectItem` function body to use `gh project view`, `gh project field-list`, and `gh project item-edit` CLI commands instead of raw GraphQL mutations
- No changes to function signature, callers, or error handling behavior
- `findProjectItemId` remains unchanged (GraphQL-based, working correctly)

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None — this is a pure implementation fix. The `ticket-fetching` spec already defines the "Move ticket to In Progress" requirement, and the behavior (best-effort move, graceful failure) remains identical. Only the underlying mechanism changes from GraphQL to `gh project` CLI.

## Impact

- `dashboard/src/lib/github.ts`: `moveProjectItem` function rewritten
- No API changes, no config changes, no new dependencies
- Callers in `start/route.ts` and `approve/route.ts` are unaffected
