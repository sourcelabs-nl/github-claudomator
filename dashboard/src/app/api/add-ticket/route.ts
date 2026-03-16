import { NextRequest, NextResponse } from "next/server";
import { getTargetForRepo } from "@/lib/config";
import { fetchReadyTickets } from "@/lib/github";
import { upsertTicket, addNotification } from "@/lib/db";

export async function POST(req: NextRequest) {
  const { issue_number, repo } = await req.json();
  if (!issue_number) return NextResponse.json({ error: "issue_number is required" }, { status: 400 });
  if (!repo) return NextResponse.json({ error: "repo is required" }, { status: 400 });

  const target = getTargetForRepo(repo);

  let issues;
  try {
    issues = fetchReadyTickets(target.repo, target.project_number, target.columns.ready);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch tickets", detail: String(err) }, { status: 500 });
  }

  const issue = issues.find((i) => i.number === issue_number);
  if (!issue) {
    return NextResponse.json({ error: `Issue #${issue_number} not found in Ready column` }, { status: 404 });
  }

  const ticket = upsertTicket(issue.number, target.repo, issue.title, "queued");
  addNotification(ticket.id, "queued", `Ticket #${issue.number} added: ${issue.title}`);

  return NextResponse.json({ ok: true, ticket });
}
