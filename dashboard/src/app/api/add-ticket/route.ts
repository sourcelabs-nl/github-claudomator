import { NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets } from "@/lib/github";
import { upsertTicket, addNotification } from "@/lib/db";

export async function POST(req: NextRequest) {
  const { issue_number } = await req.json();
  if (!issue_number) return NextResponse.json({ error: "issue_number is required" }, { status: 400 });

  const config = getConfig();
  const { repo, project_number, columns } = config.target;

  let issues;
  try {
    issues = fetchReadyTickets(repo, project_number, columns.ready);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch tickets", detail: String(err) }, { status: 500 });
  }

  const issue = issues.find((i) => i.number === issue_number);
  if (!issue) {
    return NextResponse.json({ error: `Issue #${issue_number} not found in Ready column` }, { status: 404 });
  }

  const ticket = upsertTicket(issue.number, repo, issue.title, "queued");
  addNotification(ticket.id, "queued", `Ticket #${issue.number} added: ${issue.title}`);

  return NextResponse.json({ ok: true, ticket });
}
