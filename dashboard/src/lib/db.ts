import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.join(process.cwd(), "..", "automation.db");

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    _db = new Database(DB_PATH);
    _db.pragma("journal_mode = WAL");
    _db.pragma("foreign_keys = ON");
    _db.exec(`
      CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        issue_number INTEGER NOT NULL,
        repo TEXT NOT NULL,
        title TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'assessing',
        plan_summary TEXT,
        questions TEXT,
        pr_url TEXT,
        feedback TEXT,
        clarification_comment_id INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(issue_number, repo)
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id INTEGER REFERENCES tickets(id),
        event_type TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS ticket_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id INTEGER NOT NULL REFERENCES tickets(id),
        stream TEXT NOT NULL DEFAULT 'stdout',
        content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    // Migrations for existing databases
    const columns = _db.prepare("PRAGMA table_info(tickets)").all() as { name: string }[];
    if (!columns.some((c) => c.name === "feedback")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN feedback TEXT");
    }
    if (!columns.some((c) => c.name === "clarification_comment_id")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN clarification_comment_id INTEGER");
    }
    if (!columns.some((c) => c.name === "description")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN description TEXT");
    }
    if (!columns.some((c) => c.name === "assessment_comment_id")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN assessment_comment_id INTEGER");
    }
    if (!columns.some((c) => c.name === "pid")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN pid INTEGER");
    }
    if (!columns.some((c) => c.name === "assessment_summary")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN assessment_summary TEXT");
    }
    if (!columns.some((c) => c.name === "implementation_summary")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN implementation_summary TEXT");
    }
    if (!columns.some((c) => c.name === "complexity")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN complexity TEXT");
    }
    if (!columns.some((c) => c.name === "openspec_available")) {
      _db.exec("ALTER TABLE tickets ADD COLUMN openspec_available TEXT");
    }
    // Rename state: pr_created → implemented
    _db.exec("UPDATE tickets SET state = 'implemented' WHERE state = 'pr_created'");
    _db.exec("UPDATE notifications SET event_type = 'implemented' WHERE event_type = 'pr_created'");
    // Migrate rejected → assessed (rejected state removed)
    _db.exec("UPDATE tickets SET state = 'assessed' WHERE state = 'rejected'");
  }
  return _db;
}

export type TicketState =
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
  | "archived";

export interface Ticket {
  id: number;
  issue_number: number;
  repo: string;
  title: string;
  state: TicketState;
  plan_summary: string | null;
  questions: string | null;
  pr_url: string | null;
  feedback: string | null;
  clarification_comment_id: number | null;
  assessment_comment_id: number | null;
  pid: number | null;
  description: string | null;
  assessment_summary: string | null;
  implementation_summary: string | null;
  complexity: string | null;
  openspec_available: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: number;
  ticket_id: number | null;
  event_type: string;
  message: string;
  created_at: string;
}

export function getAllTickets(): Ticket[] {
  return getDb().prepare("SELECT * FROM tickets ORDER BY updated_at DESC").all() as Ticket[];
}

export function getTicketById(id: number): Ticket | undefined {
  return getDb().prepare("SELECT * FROM tickets WHERE id = ?").get(id) as Ticket | undefined;
}

export function upsertTicket(issueNumber: number, repo: string, title: string, state: TicketState, description?: string, openspecAvailable?: string): Ticket {
  const db = getDb();
  db.prepare(`
    INSERT INTO tickets (issue_number, repo, title, state, description, openspec_available)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(issue_number, repo) DO UPDATE SET
      title = excluded.title,
      state = excluded.state,
      description = COALESCE(excluded.description, tickets.description),
      openspec_available = COALESCE(excluded.openspec_available, tickets.openspec_available),
      updated_at = datetime('now')
  `).run(issueNumber, repo, title, state, description ?? null, openspecAvailable ?? null);
  return db.prepare("SELECT * FROM tickets WHERE issue_number = ? AND repo = ?").get(issueNumber, repo) as Ticket;
}

export function updateTicketState(id: number, state: TicketState, extra?: { plan_summary?: string; questions?: string; pr_url?: string; feedback?: string; clarification_comment_id?: number; assessment_comment_id?: number; assessment_summary?: string; implementation_summary?: string; complexity?: string; openspec_available?: string }): void {
  const sets = ["state = ?", "updated_at = datetime('now')"];
  const params: unknown[] = [state];

  if (extra?.plan_summary !== undefined) {
    sets.push("plan_summary = ?");
    params.push(extra.plan_summary);
  }
  if (extra?.questions !== undefined) {
    sets.push("questions = ?");
    params.push(extra.questions);
  }
  if (extra?.pr_url !== undefined) {
    sets.push("pr_url = ?");
    params.push(extra.pr_url);
  }
  if (extra?.feedback !== undefined) {
    sets.push("feedback = ?");
    params.push(extra.feedback);
  }
  if (extra?.clarification_comment_id !== undefined) {
    sets.push("clarification_comment_id = ?");
    params.push(extra.clarification_comment_id);
  }
  if (extra?.assessment_comment_id !== undefined) {
    sets.push("assessment_comment_id = ?");
    params.push(extra.assessment_comment_id);
  }
  if (extra?.assessment_summary !== undefined) {
    sets.push("assessment_summary = ?");
    params.push(extra.assessment_summary);
  }
  if (extra?.implementation_summary !== undefined) {
    sets.push("implementation_summary = ?");
    params.push(extra.implementation_summary);
  }
  if (extra?.complexity !== undefined) {
    sets.push("complexity = ?");
    params.push(extra.complexity);
  }
  if (extra?.openspec_available !== undefined) {
    sets.push("openspec_available = ?");
    params.push(extra.openspec_available);
  }
  params.push(id);

  getDb().prepare(`UPDATE tickets SET ${sets.join(", ")} WHERE id = ?`).run(...params);
}

export function updateTicketInfo(id: number, title: string, description?: string, openspecAvailable?: string): void {
  getDb().prepare(`
    UPDATE tickets SET title = ?, description = COALESCE(?, description), openspec_available = COALESCE(?, openspec_available), updated_at = datetime('now') WHERE id = ?
  `).run(title, description ?? null, openspecAvailable ?? null, id);
}

export function addNotification(ticketId: number | null, eventType: string, message: string): void {
  getDb().prepare("INSERT INTO notifications (ticket_id, event_type, message) VALUES (?, ?, ?)").run(ticketId, eventType, message);
}

export function getRecentNotifications(limit = 50): Notification[] {
  return getDb().prepare("SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?").all(limit) as Notification[];
}

export function clearNotifications(): void {
  getDb().prepare("DELETE FROM notifications").run();
}

export interface TicketLog {
  id: number;
  ticket_id: number;
  stream: string;
  content: string;
  created_at: string;
}

export function appendTicketLog(ticketId: number, stream: "stdout" | "stderr" | "hook", content: string): void {
  getDb().prepare("INSERT INTO ticket_logs (ticket_id, stream, content) VALUES (?, ?, ?)").run(ticketId, stream, content);
}

export function getTicketLogs(ticketId: number, afterId = 0): TicketLog[] {
  return getDb().prepare("SELECT * FROM ticket_logs WHERE ticket_id = ? AND id > ? ORDER BY id ASC").all(ticketId, afterId) as TicketLog[];
}

export function clearTicketLogs(ticketId: number): void {
  getDb().prepare("DELETE FROM ticket_logs WHERE ticket_id = ?").run(ticketId);
}

export function appendStageDivider(ticketId: number, stage: string): void {
  const now = new Date().toISOString().replace("T", " ").slice(0, 19);
  appendTicketLog(ticketId, "stderr", `\n--- [${now}] ${stage} ---\n\n`);
}
