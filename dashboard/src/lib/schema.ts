import { sqliteTable, text, int, unique } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const tickets = sqliteTable(
  "tickets",
  {
    id: int().primaryKey({ autoIncrement: true }),
    issue_number: int().notNull(),
    repo: text().notNull(),
    title: text().notNull(),
    state: text().notNull().default("assessing"),
    plan_summary: text(),
    questions: text(),
    pr_url: text(),
    feedback: text(),
    clarification_comment_id: int(),
    description: text(),
    assessment_comment_id: int(),
    pid: int(),
    assessment_summary: text(),
    implementation_summary: text(),
    complexity: text(),
    openspec_available: text(),
    claimed_by: text(),
    created_at: text().notNull().default(sql`(datetime('now'))`),
    updated_at: text().notNull().default(sql`(datetime('now'))`),
  },
  (table) => [unique().on(table.issue_number, table.repo)]
);

export const notifications = sqliteTable("notifications", {
  id: int().primaryKey({ autoIncrement: true }),
  ticket_id: int().references(() => tickets.id),
  event_type: text().notNull(),
  message: text().notNull(),
  created_at: text().notNull().default(sql`(datetime('now'))`),
});

export const ticketLogs = sqliteTable("ticket_logs", {
  id: int().primaryKey({ autoIncrement: true }),
  ticket_id: int()
    .notNull()
    .references(() => tickets.id),
  stream: text().notNull().default("stdout"),
  content: text().notNull(),
  created_at: text().notNull().default(sql`(datetime('now'))`),
});
