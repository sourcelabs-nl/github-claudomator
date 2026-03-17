## MODIFIED Requirements

### Requirement: Database initialization
The dashboard database initialization in `getDb()` SHALL return a Drizzle `BetterSQLite3Database` instance instead of a raw `better-sqlite3` `Database` instance. All query functions SHALL use the Drizzle query builder with the schema tables. Types SHALL be inferred from the Drizzle schema using `InferSelectModel`.

#### Scenario: getDb returns Drizzle instance
- **WHEN** `getDb()` is called
- **THEN** it returns a `BetterSQLite3Database` instance wrapping the underlying SQLite connection
- **AND** the instance is configured with WAL mode and foreign keys

#### Scenario: Types inferred from schema
- **WHEN** `Ticket`, `Notification`, or `TicketLog` types are imported from `db.ts`
- **THEN** they are type aliases derived from `InferSelectModel` on the Drizzle schema tables
- **AND** no hand-written interfaces exist for these types

#### Scenario: All query functions use Drizzle query builder
- **WHEN** any query function in `db.ts` is called
- **THEN** it uses Drizzle's `select()`, `insert()`, `update()`, or `delete()` methods
- **AND** no raw `prepare()` or `exec()` SQL statements are used for data access

#### Scenario: No raw database access from API routes
- **WHEN** an API route needs to query the database
- **THEN** it calls a function exported from `db.ts`
- **AND** it does not access the Drizzle or better-sqlite3 instance directly
