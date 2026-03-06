import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets, postIssueComment } from "@/lib/github";
import { upsertTicket, updateTicketState, addNotification, getDb } from "@/lib/db";
import { runScript } from "@/lib/runner";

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
  const newTickets: { ticket: { id: number; issue_number: number }; issue: typeof issues[0] }[] = [];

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
    newTickets.push({ ticket, issue });
  }

  // Auto-assess new tickets sequentially (runs in background after response)
  assessTickets(newTickets, repo);

  return NextResponse.json({ tickets: results });
}

async function assessTickets(
  items: { ticket: { id: number; issue_number: number }; issue: { number: number; title: string; body: string; comments: string[] } }[],
  repo: string
) {
  for (const { ticket, issue } of items) {
    updateTicketState(ticket.id, "assessing");
    addNotification(ticket.id, "assessing", `Assessing ticket #${ticket.issue_number}`);

    try {
      const assessResult = await runScript("assess-ticket.sh", [
        String(issue.number),
        issue.title,
        issue.body,
        JSON.stringify(issue.comments),
      ], { REPO: repo }, ticket.id);

      let assessment;
      try {
        assessment = JSON.parse(assessResult.stdout.trim());
      } catch {
        updateTicketState(ticket.id, "blocked", { questions: `Assessment failed: ${assessResult.stderr}` });
        addNotification(ticket.id, "blocked", `Assessment failed for #${ticket.issue_number}`);
        continue;
      }

      if (assessment.status === "needs_clarification") {
        const questionsText = assessment.questions.join("\n");
        updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
        addNotification(ticket.id, "needs_clarification", `Ticket #${ticket.issue_number} needs clarification`);

        try {
          const commentBody = `## Automation: Needs Clarification\n\n${assessment.questions.map((q: string) => `- [ ] ${q}`).join("\n")}`;
          postIssueComment(repo, issue.number, commentBody);
        } catch { /* best effort */ }
      } else {
        const summary = assessment.summary ?? "";
        updateTicketState(ticket.id, "assessed", { plan_summary: summary });
        addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} assessed and ready`);
      }
    } catch (err) {
      updateTicketState(ticket.id, "blocked", { questions: `Assessment error: ${String(err)}` });
      addNotification(ticket.id, "blocked", `Assessment error for #${ticket.issue_number}`);
    }
  }
}
