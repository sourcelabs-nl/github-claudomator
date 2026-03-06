import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, clearTicketLogs } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets, postIssueComment } from "@/lib/github";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const config = getConfig();

  // Re-fetch the issue to get latest comments
  let issues;
  try {
    issues = fetchReadyTickets(config.target.repo, config.target.project_number, config.target.columns.ready);
  } catch {
    return NextResponse.json({ error: "Failed to fetch issue data" }, { status: 500 });
  }

  const issue = issues.find((i) => i.number === ticket.issue_number);
  if (!issue) {
    return NextResponse.json({ error: "Issue not found in Ready column" }, { status: 404 });
  }

  updateTicketState(ticket.id, "assessing");
  addNotification(ticket.id, "assessing", `Re-assessing ticket #${ticket.issue_number}`);
  clearTicketLogs(ticket.id);

  const assessResult = await runScript("assess-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
    JSON.stringify(issue.comments),
  ], { REPO: config.target.repo }, ticket.id);

  let assessment;
  try {
    assessment = JSON.parse(assessResult.stdout.trim());
  } catch {
    updateTicketState(ticket.id, "blocked", { questions: `Re-assessment failed: ${assessResult.stderr}` });
    addNotification(ticket.id, "blocked", `Re-assessment failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: "Assessment failed" }, { status: 500 });
  }

  if (assessment.status === "needs_clarification") {
    const questionsText = assessment.questions.join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
    addNotification(ticket.id, "needs_clarification", `Ticket #${ticket.issue_number} still needs clarification`);

    try {
      const commentBody = `## Automation: Still Needs Clarification\n\n${assessment.questions.map((q: string) => `- [ ] ${q}`).join("\n")}`;
      postIssueComment(config.target.repo, issue.number, commentBody);
    } catch { /* best effort */ }

    return NextResponse.json({ state: "needs_clarification" });
  }

  // Clear — mark as assessed
  const summary = assessment.summary ?? "";
  updateTicketState(ticket.id, "assessed", { plan_summary: summary });
  addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} assessed and ready`);

  return NextResponse.json({ state: "assessed" });
}
