## 1. Dependencies

- [x] 1.1 Add `drizzle-orm` and `drizzle-kit` to `dashboard/package.json` and install

## 2. Schema and Config

- [x] 2.1 Create `dashboard/src/lib/schema.ts` defining tickets, notifications, and ticket_logs tables using Drizzle's SQLite table builders
- [x] 2.2 Create `dashboard/drizzle.config.ts` with SQLite dialect, schema path, and output directory

## 3. Baseline Migration

- [x] 3.1 Run `npx drizzle-kit generate` to generate the baseline migration SQL
- [x] 3.2 Verify the generated migration uses `CREATE TABLE IF NOT EXISTS` (edit if needed for safety against existing databases)

## 4. Database Initialization

- [x] 4.1 Update `dashboard/src/lib/db.ts` to import and run Drizzle `migrate()` at initialization, replacing all inline `CREATE TABLE` and `ALTER TABLE` migration code
- [x] 4.2 Keep WAL mode and foreign key pragmas in `db.ts`
- [x] 4.3 Remove all inline migration code (PRAGMA table_info checks, ALTER TABLE statements, state-migration UPDATEs)

## 5. Verification

- [x] 5.1 Start the dashboard with the existing `automation.db` and verify it starts without errors
- [x] 5.2 Verify all ticket data is preserved and the dashboard functions correctly
