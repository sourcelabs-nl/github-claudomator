# Drizzle Migrations

## Purpose
Manage database schema evolution using Drizzle ORM's migration system, replacing inline schema management with a versioned migration approach.

## Requirements
### Requirement: Drizzle schema defines all database tables
The dashboard SHALL define all database tables (tickets, notifications, ticket_logs) in a Drizzle schema file at `dashboard/src/lib/schema.ts`. The schema SHALL be the single source of truth for the database structure.

#### Scenario: Schema defines tickets table
- **WHEN** the schema file is loaded
- **THEN** it exports a `tickets` table definition with all current columns: id, issue_number, repo, title, state, plan_summary, questions, pr_url, feedback, clarification_comment_id, description, assessment_comment_id, pid, assessment_summary, implementation_summary, complexity, openspec_available, created_at, updated_at
- **AND** the unique constraint on (issue_number, repo) is defined

#### Scenario: Schema defines notifications table
- **WHEN** the schema file is loaded
- **THEN** it exports a `notifications` table definition with columns: id, ticket_id, event_type, message, created_at

#### Scenario: Schema defines ticket_logs table
- **WHEN** the schema file is loaded
- **THEN** it exports a `ticket_logs` table definition with columns: id, ticket_id, stream, content, created_at

### Requirement: Drizzle config for drizzle-kit
The dashboard SHALL provide a `drizzle.config.ts` at the dashboard root that configures drizzle-kit with the schema path, SQLite dialect, and the database file path.

#### Scenario: drizzle-kit generate uses config
- **WHEN** a developer runs `npx drizzle-kit generate` in the dashboard directory
- **THEN** drizzle-kit reads the config and generates a migration SQL file in the `drizzle/` directory

### Requirement: Baseline migration matches current schema
The dashboard SHALL include a baseline migration in `dashboard/drizzle/` that creates the full current schema. The migration SQL SHALL use `CREATE TABLE IF NOT EXISTS` so it is safe to run against existing databases.

#### Scenario: Baseline migration on fresh database
- **WHEN** the application starts with no existing database
- **THEN** the baseline migration creates all three tables with the correct schema

#### Scenario: Baseline migration on existing database
- **WHEN** the application starts with an existing database that already has all tables
- **THEN** the baseline migration is a no-op and no data is lost

### Requirement: Migrations applied at startup
The dashboard SHALL run Drizzle migrations during database initialization in `getDb()`. The `migrate()` function SHALL apply any pending migrations from the `drizzle/` directory.

#### Scenario: Pending migration applied on startup
- **WHEN** the application starts and a new migration exists that has not been applied
- **THEN** the migration is applied to the database automatically

#### Scenario: No pending migrations
- **WHEN** the application starts and all migrations have been applied
- **THEN** no schema changes occur
