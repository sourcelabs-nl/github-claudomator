import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets } from "@/lib/github";
import { upsertTicket, addNotification, getDb } from "@/lib/db";

export async function POST() {
  const config = getConfig();
  const { repo, project_number, columns } = config.target;

  let issues;
  try {
    issues = fetchReadyTickets(repo, project_number, columns.ready);
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to fetch tickets", detail: String(err) },
      { status: 500 }
    );
  }

  if (issues.length === 0) {
    return NextResponse.json({ message: "No tickets in Ready column", tickets: [] });
  }

  const results = [];

  for (const issue of issues) {
    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM tickets WHERE issue_number = ? AND repo = ?")
      .get(issue.number, repo) as { id: number } | undefined;

    if (existing) {
      results.push({ issue: issue.number, skipped: true });
      continue;
    }

    const ticket = upsertTicket(issue.number, repo, issue.title, "queued");
    addNotification(ticket.id, "queued", `Imported ticket #${issue.number}: ${issue.title}`);
    results.push({ issue: issue.number, state: "queued" });
  }

  return NextResponse.json({ tickets: results });
}
