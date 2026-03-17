## Why

The dashboard's data access layer uses raw `better-sqlite3` prepared statements with hand-written SQL and manual type casts (`as Ticket[]`). Since Drizzle ORM is already installed for migrations, the query layer should also use Drizzle to get type-safe queries derived from the schema, eliminating duplicate type definitions and unsafe casts.

## What Changes

- Replace all raw `better-sqlite3` prepared statements in `db.ts` with Drizzle query builder calls
- Remove hand-written `Ticket`, `Notification`, and `TicketLog` interfaces — export inferred types from the Drizzle schema instead
- Change `getDb()` to return a Drizzle database instance instead of a raw `better-sqlite3` instance
- Migrate 3 API routes that use raw `getDb()` directly (`hooks`, `reset`, `scan`) to use Drizzle queries or new db functions
- Keep the `TicketState` type union as-is (it defines valid states, not a database row shape)

## Capabilities

### New Capabilities

_None_

### Modified Capabilities

- `dashboard`: Database initialization returns Drizzle instance; all query functions use Drizzle query builder; types inferred from schema

## Impact

- **Files modified**: `dashboard/src/lib/db.ts` (query rewrite), `dashboard/src/app/api/hooks/route.ts`, `dashboard/src/app/api/reset/route.ts`, `dashboard/src/app/api/scan/route.ts` (migrate raw getDb usage)
- **Exports changed**: `getDb()` returns `BetterSQLite3Database` instead of `Database.Database`, `Ticket`/`Notification`/`TicketLog` become type aliases inferred from schema
- **No schema or migration changes** — this is purely a query layer refactor
