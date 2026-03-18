import Database from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { eq, and, desc, asc, gt, inArray, sql, type InferSelectModel } from "drizzle-orm";
import path from "path";
import { tickets, notifications, ticketLogs } from "./schema";
import { getConfig } from "./config";

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

let _db: BetterSQLite3Database | null = null;

export function getDb(): BetterSQLite3Database {
  if (!_db) {
    const dbPath = path.join(getConfig().data_dir, "automation.db");
    const sqlite = new Database(dbPath);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");

    _db = drizzle({ client: sqlite });
    migrate(_db, { migrationsFolder: MIGRATIONS_FOLDER });
  }
  return _db;
}

export type TicketState =
  | "ready"
  | "queued"
  | "assessing"
  | "assessed"
  | "needs_clarification"
  | "planning"
  | "plan_ready"
  | "approved"
  | "implementing"
  | "implemented"
  | "blocked"
  | "dismissed"
  | "archived"
  | "unavailable";

export type Ticket = InferSelectModel<typeof tickets>;
export type Notification = InferSelectModel<typeof notifications>;
export type TicketLog = InferSelectModel<typeof ticketLogs>;

export function getAllTickets(): Ticket[] {
  return getDb().select().from(tickets).orderBy(desc(tickets.updated_at)).all();
}

export function getTicketById(id: number): Ticket | undefined {
  return getDb().select().from(tickets).where(eq(tickets.id, id)).get();
}

export function getTicketByIssueNumber(issueNumber: number): Pick<Ticket, "id"> | undefined {
  return getDb()
    .select({ id: tickets.id })
    .from(tickets)
    .where(eq(tickets.issue_number, issueNumber))
    .get();
}

export function getTicketByIssueNumberAndRepo(issueNumber: number, repo: string): Ticket | undefined {
  return getDb()
    .select()
    .from(tickets)
    .where(and(eq(tickets.issue_number, issueNumber), eq(tickets.repo, repo)))
    .get();
}

export function getTicketsByStates(states: TicketState[]): Ticket[] {
  return getDb()
    .select()
    .from(tickets)
    .where(inArray(tickets.state, states))
    .all();
}

export function getTicketsByRepoAndStates(repo: string, states: TicketState[]): Ticket[] {
  return getDb()
    .select()
    .from(tickets)
    .where(and(eq(tickets.repo, repo), inArray(tickets.state, states)))
    .all();
}

export function upsertTicket(issueNumber: number, repo: string, title: string, state: TicketState, description?: string, openspecAvailable?: string): Ticket {
  const db = getDb();
  db.insert(tickets)
    .values({
      issue_number: issueNumber,
      repo,
      title,
      state,
      description: description ?? null,
      openspec_available: openspecAvailable ?? null,
    })
    .onConflictDoUpdate({
      target: [tickets.issue_number, tickets.repo],
      set: {
        title,
        state,
        description: description != null ? description : sql`COALESCE(${description ?? null}, ${tickets.description})`,
        openspec_available: openspecAvailable != null ? openspecAvailable : sql`COALESCE(${openspecAvailable ?? null}, ${tickets.openspec_available})`,
        updated_at: sql`datetime('now')`,
      },
    })
    .run();
  return db.select().from(tickets).where(and(eq(tickets.issue_number, issueNumber), eq(tickets.repo, repo))).get()!;
}

export function updateTicketState(id: number, state: TicketState, extra?: { plan_summary?: string; questions?: string; pr_url?: string; feedback?: string; clarification_comment_id?: number; assessment_comment_id?: number; assessment_summary?: string; implementation_summary?: string; complexity?: string; openspec_available?: string; claimed_by?: string }): void {
  const values: Record<string, unknown> = {
    state,
    updated_at: sql`datetime('now')`,
  };
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined) {
        values[key] = value;
      }
    }
  }
  getDb().update(tickets).set(values).where(eq(tickets.id, id)).run();
}

export function updateTicketInfo(id: number, title: string, description?: string, openspecAvailable?: string): void {
  getDb()
    .update(tickets)
    .set({
      title,
      description: description != null ? description : sql`${tickets.description}`,
      openspec_available: openspecAvailable != null ? openspecAvailable : sql`${tickets.openspec_available}`,
      updated_at: sql`datetime('now')`,
    })
    .where(eq(tickets.id, id))
    .run();
}

export function setTicketPid(id: number, pid: number | null): void {
  getDb().update(tickets).set({ pid }).where(eq(tickets.id, id)).run();
}

export function getTicketPid(ticketId: number): number | null {
  const row = getDb()
    .select({ pid: tickets.pid })
    .from(tickets)
    .where(eq(tickets.id, ticketId))
    .get();
  return row?.pid ?? null;
}

export function addNotification(ticketId: number | null, eventType: string, message: string): void {
  getDb().insert(notifications).values({ ticket_id: ticketId, event_type: eventType, message }).run();
}

export function getRecentNotifications(limit = 50): Notification[] {
  return getDb().select().from(notifications).orderBy(desc(notifications.created_at)).limit(limit).all();
}

export function clearNotifications(): void {
  getDb().delete(notifications).run();
}

export function appendTicketLog(ticketId: number, stream: "stdout" | "stderr" | "hook", content: string): void {
  getDb().insert(ticketLogs).values({ ticket_id: ticketId, stream, content }).run();
}

export function getTicketLogs(ticketId: number, afterId = 0): TicketLog[] {
  return getDb()
    .select()
    .from(ticketLogs)
    .where(and(eq(ticketLogs.ticket_id, ticketId), gt(ticketLogs.id, afterId)))
    .orderBy(asc(ticketLogs.id))
    .all();
}

export function clearTicketLogs(ticketId: number): void {
  getDb().delete(ticketLogs).where(eq(ticketLogs.ticket_id, ticketId)).run();
}

export function appendStageDivider(ticketId: number, stage: string): void {
  const now = new Date().toISOString().replace("T", " ").slice(0, 19);
  appendTicketLog(ticketId, "stderr", `\n--- [${now}] ${stage} ---\n\n`);
}

export function getTicketLogsByStream(ticketId: number, stream: string): { content: string }[] {
  return getDb()
    .select({ content: ticketLogs.content })
    .from(ticketLogs)
    .where(and(eq(ticketLogs.ticket_id, ticketId), eq(ticketLogs.stream, stream)))
    .orderBy(asc(ticketLogs.id))
    .all();
}

export function getLastTicketLogTime(ticketId: number): string | undefined {
  const row = getDb()
    .select({ created_at: ticketLogs.created_at })
    .from(ticketLogs)
    .where(eq(ticketLogs.ticket_id, ticketId))
    .orderBy(desc(ticketLogs.id))
    .limit(1)
    .get();
  return row?.created_at;
}

export function resetAllData(): void {
  const db = getDb();
  db.delete(ticketLogs).run();
  db.delete(notifications).run();
  db.delete(tickets).run();
}
