import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification } from "@/lib/db";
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

  const assessResult = await runScript("assess-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
    JSON.stringify(issue.comments),
  ], { REPO: config.target.repo });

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

  // Clear — proceed to planning
  updateTicketState(ticket.id, "planning");
  addNotification(ticket.id, "planning", `Planning ticket #${ticket.issue_number}`);

  const planResult = await runScript("plan-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
  ], { REPO: config.target.repo });

  let plan;
  try {
    plan = JSON.parse(planResult.stdout.trim());
  } catch {
    updateTicketState(ticket.id, "blocked", { questions: `Planning failed: ${planResult.stderr}` });
    addNotification(ticket.id, "blocked", `Planning failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: "Planning failed" }, { status: 500 });
  }

  if (plan.status === "has_doubts") {
    const doubtsText = plan.doubts.join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: doubtsText });
    addNotification(ticket.id, "needs_clarification", `Planning raised doubts for #${ticket.issue_number}`);
    return NextResponse.json({ state: "needs_clarification" });
  }

  updateTicketState(ticket.id, "plan_ready", { plan_summary: plan.summary });
  addNotification(ticket.id, "plan_ready", `Plan ready for #${ticket.issue_number}`);

  try {
    postIssueComment(config.target.repo, issue.number, `## Automation: Plan Ready\n\n${plan.summary}\n\n_Awaiting approval on the dashboard._`);
  } catch { /* best effort */ }

  return NextResponse.json({ state: "plan_ready" });
}
