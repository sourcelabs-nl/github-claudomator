## Context

Drizzle ORM was added for schema migrations but the query layer still uses raw `better-sqlite3` with manual SQL strings and `as Type` casts. The schema is defined in `schema.ts` but types are duplicated as hand-written interfaces in `db.ts`. Three API routes also access the raw database directly.

## Goals / Non-Goals

**Goals:**
- Use Drizzle's query builder for all data access in `db.ts`
- Infer `Ticket`, `Notification`, and `TicketLog` types from the Drizzle schema
- Expose Drizzle DB instance from `getDb()` so routes that need custom queries use Drizzle too
- Maintain identical external function signatures (same function names, parameters, return shapes)

**Non-Goals:**
- Changing the database schema or adding migrations
- Refactoring API route handlers beyond swapping `getDb()` usage
- Adding Drizzle relational queries or complex joins

## Decisions

### `getDb()` returns Drizzle instance, not raw better-sqlite3

**Rationale**: All consumers should use the Drizzle query builder. The raw `better-sqlite3` instance is only needed internally for pragmas and migration setup. Export type will be `BetterSQLite3Database`.

**Alternative considered**: Keep returning raw instance and create a separate `getDrizzle()` — adds confusion about which to use.

### Infer types with `InferSelectModel` from schema tables

**Rationale**: `InferSelectModel<typeof tickets>` produces the exact same shape as the hand-written `Ticket` interface but stays in sync with the schema automatically. Export as `type Ticket = InferSelectModel<typeof tickets>`.

### Use `sql` template literal for `datetime('now')` in updates

**Rationale**: Drizzle's `.set()` accepts column values but SQLite's `datetime('now')` needs `sql\`datetime('now')\``. This is the standard Drizzle pattern for SQL expressions in updates.

### Move raw queries from routes into `db.ts` functions

**Rationale**: `hooks/route.ts` does `SELECT id FROM tickets WHERE issue_number = ?`, `scan/route.ts` does filtered selects, and `reset/route.ts` does bulk deletes. These should be proper db functions (`getTicketByIssueNumber`, `getTicketsByRepoAndStates`, `resetAllData`) so no route touches the database directly.

## Risks / Trade-offs

- **Risk**: Drizzle's upsert API may differ from raw SQL `ON CONFLICT` syntax → **Mitigation**: Drizzle supports `.onConflictDoUpdate()` which maps directly
- **Trade-off**: Slight increase in abstraction for simple queries like `DELETE FROM notifications` → Acceptable for consistency and type safety
