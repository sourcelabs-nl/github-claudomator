## 1. Replace moveProjectItem implementation

- [x] 1.1 Replace the `moveProjectItem` function body in `dashboard/src/lib/github.ts` to use `gh project view`, `gh project field-list`, and `gh project item-edit` CLI commands instead of raw GraphQL queries/mutations
- [x] 1.2 Verify the function still throws on failure (so callers' try/catch behavior is preserved)

## 2. Verify

- [ ] 2.1 Test that the dashboard can move a ticket to "In progress" on the project board by triggering the Start action
