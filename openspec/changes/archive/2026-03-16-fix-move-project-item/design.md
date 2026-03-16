## Context

The `moveProjectItem` function in `dashboard/src/lib/github.ts` uses raw GraphQL queries and mutations to update a ticket's status on the GitHub Project V2 board. It makes two GraphQL calls: one to fetch the project ID, Status field ID, and option IDs, then a mutation to update the item. This approach silently fails in this project, while the `gh project` CLI commands work reliably for the same operation.

The function is called from two places:
- `dashboard/src/app/api/start/route.ts` — when planning starts
- `dashboard/src/app/api/approve/route.ts` — when implementation starts

Both callers wrap it in try/catch and treat failure as non-fatal (best-effort).

## Goals / Non-Goals

**Goals:**
- Replace the `moveProjectItem` implementation with `gh project` CLI commands
- Maintain the same function signature and error behavior

**Non-Goals:**
- Changing `findProjectItemId` (it works fine via GraphQL)
- Adding new status transitions (e.g., "Done")
- Caching project/field IDs for performance

## Decisions

### Use `gh project` CLI instead of raw GraphQL

**Decision**: Replace the two GraphQL calls with three `gh project` CLI commands:
1. `gh project view <number> --owner <org> --format json` → project ID
2. `gh project field-list <number> --owner <org> --format json` → Status field ID + option IDs
3. `gh project item-edit --project-id <id> --id <item-id> --field-id <field-id> --single-select-option-id <option-id>` → set status

**Rationale**: The CLI approach works in another project with the same setup. The CLI handles authentication, API versioning, and GraphQL schema differences internally, which may explain why the raw GraphQL approach fails.

**Alternative considered**: Debug the GraphQL approach to find the root cause. Rejected because the CLI approach is simpler, proven to work, and the function is small enough that the implementation swap is trivial.

### Parse CLI JSON output with jq-style logic in TypeScript

**Decision**: Parse the JSON output from `gh project` commands in TypeScript rather than piping through `jq`.

**Rationale**: The codebase already uses `JSON.parse()` on `execSync` output throughout `github.ts`. Keeping it consistent avoids a `jq` dependency.

## Risks / Trade-offs

- **[Risk] CLI output format changes** → Low risk. `gh project` commands with `--format json` have stable output. Mitigation: the function is small and easy to update.
- **[Trade-off] Three shell commands instead of two GraphQL calls** → Slightly more overhead per invocation. Acceptable because this runs at most once per ticket state transition and is already best-effort.
