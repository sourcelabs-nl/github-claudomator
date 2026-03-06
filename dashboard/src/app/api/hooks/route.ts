import { NextRequest, NextResponse } from "next/server";
import { getDb, updateTicketState, addNotification, type TicketState } from "@/lib/db";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { issue_number, repo, state, plan_summary, questions, pr_url, message } = body;

  if (!issue_number || !state) {
    return NextResponse.json({ error: "issue_number and state are required" }, { status: 400 });
  }

  const db = getDb();
  const ticket = db
    .prepare("SELECT * FROM tickets WHERE issue_number = ? AND repo = ?")
    .get(issue_number, repo ?? "") as { id: number } | undefined;

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  updateTicketState(ticket.id, state as TicketState, { plan_summary, questions, pr_url });
  addNotification(ticket.id, state, message ?? `Ticket #${issue_number} moved to ${state}`);

  return NextResponse.json({ ok: true });
}
