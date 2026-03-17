## 1. Types and Initialization

- [x] 1.1 Change `getDb()` to return a Drizzle `BetterSQLite3Database` instance, keeping pragmas and migration setup
- [x] 1.2 Replace hand-written `Ticket`, `Notification`, and `TicketLog` interfaces with `InferSelectModel` type aliases from the schema

## 2. Query Functions

- [x] 2.1 Rewrite `getAllTickets` using Drizzle `select().from(tickets).orderBy()`
- [x] 2.2 Rewrite `getTicketById` using Drizzle `select().from(tickets).where()`
- [x] 2.3 Rewrite `upsertTicket` using Drizzle `insert().onConflictDoUpdate()`
- [x] 2.4 Rewrite `updateTicketState` using Drizzle `update().set().where()`
- [x] 2.5 Rewrite `updateTicketInfo` using Drizzle `update().set().where()`
- [x] 2.6 Rewrite `addNotification` using Drizzle `insert().values()`
- [x] 2.7 Rewrite `getRecentNotifications` using Drizzle `select().from().orderBy().limit()`
- [x] 2.8 Rewrite `clearNotifications` using Drizzle `delete()`
- [x] 2.9 Rewrite `appendTicketLog` using Drizzle `insert().values()`
- [x] 2.10 Rewrite `getTicketLogs` using Drizzle `select().from().where().orderBy()`
- [x] 2.11 Rewrite `clearTicketLogs` using Drizzle `delete().where()`

## 3. Migrate Raw DB Access from Routes

- [x] 3.1 Add `getTicketByIssueNumber` function to `db.ts` and update `hooks/route.ts` to use it
- [x] 3.2 Add `getTicketsByRepoAndStates` function to `db.ts` and update `scan/route.ts` to use it
- [x] 3.3 Add `getTicketByIssueNumberAndRepo` function to `db.ts` and update `scan/route.ts` to use it
- [x] 3.4 Add `resetAllData` function to `db.ts` and update `reset/route.ts` to use it

## 4. Verification

- [x] 4.1 Start the dashboard and verify it compiles and runs without errors
- [x] 4.2 Verify all API endpoints return correct data
