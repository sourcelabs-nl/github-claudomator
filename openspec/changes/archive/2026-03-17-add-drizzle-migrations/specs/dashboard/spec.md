## MODIFIED Requirements

### Requirement: Database initialization
The dashboard database initialization in `getDb()` SHALL replace all inline `ALTER TABLE` migration code and state-migration `UPDATE` statements with a single Drizzle `migrate()` call. The `CREATE TABLE IF NOT EXISTS` statements SHALL be removed from `db.ts` as they are now handled by the baseline migration. WAL mode and foreign key pragmas SHALL remain.

#### Scenario: Database initialized via Drizzle migrations
- **WHEN** `getDb()` is called for the first time
- **THEN** the SQLite database is opened with WAL mode and foreign keys enabled
- **AND** `migrate()` is called to apply any pending migrations
- **AND** no inline `ALTER TABLE` or `CREATE TABLE` statements are executed in `db.ts`

#### Scenario: Existing query functions unchanged
- **WHEN** any query function (getAllTickets, getTicketById, upsertTicket, etc.) is called
- **THEN** it continues to use `better-sqlite3` prepared statements directly
- **AND** no Drizzle query builder is used for data access
