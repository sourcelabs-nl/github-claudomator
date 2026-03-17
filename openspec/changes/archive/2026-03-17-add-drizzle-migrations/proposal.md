## Why

The dashboard database schema is managed through inline `ALTER TABLE` migrations in `db.ts`, which are fragile, unversioned, and accumulate technical debt as the schema evolves. Introducing Drizzle ORM with drizzle-kit provides structured, versioned schema migrations while preserving the existing `better-sqlite3` driver and raw SQL query style.

## What Changes

- Add `drizzle-orm` and `drizzle-kit` as dashboard dependencies
- Define a Drizzle schema file reflecting the current database state (baseline)
- Generate a baseline migration from the introspected schema
- Replace inline `ALTER TABLE` migration code in `db.ts` with Drizzle's migration runner
- Add `drizzle.config.ts` configuration file
- Keep all existing query functions using `better-sqlite3` prepared statements (no ORM query rewrite)

## Capabilities

### New Capabilities
- `drizzle-migrations`: Versioned database schema management using Drizzle ORM and drizzle-kit, replacing inline ALTER TABLE migrations

### Modified Capabilities
- `dashboard`: Database initialization changes from inline migrations to Drizzle migration runner

## Impact

- **Dependencies**: New npm packages `drizzle-orm` and `drizzle-kit` added to `dashboard/package.json`
- **Files modified**: `dashboard/src/lib/db.ts` (migration code replaced with Drizzle migrate call)
- **Files added**: `dashboard/src/lib/schema.ts` (Drizzle schema), `dashboard/drizzle.config.ts`, `dashboard/drizzle/` migration directory
- **Data safety**: Existing `automation.db` is preserved — baseline migration uses `CREATE TABLE IF NOT EXISTS` to be safe against existing databases
- **Query layer**: No changes to existing query functions — they continue using `better-sqlite3` directly
