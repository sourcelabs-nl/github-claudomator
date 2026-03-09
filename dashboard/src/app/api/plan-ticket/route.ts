import { NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets, postIssueComment } from "@/lib/github";
import { upsertTicket, updateTicketState, addNotification } from "@/lib/db";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { issue_number } = await req.json();
  if (!issue_number) return NextResponse.json({ error: "issue_number is required" }, { status: 400 });

  const config = getConfig();
  const { repo, project_number, columns } = config.target;

  // Fetch the specific issue from the project board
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

  const ticket = upsertTicket(issue.number, repo, issue.title, "planning");
  addNotification(ticket.id, "planning", `Planning ticket #${issue.number}: ${issue.title}`);

  const planResult = await runScript("plan-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
  ], { REPO: repo });

  let plan;
  try {
    plan = JSON.parse(planResult.stdout.trim());
  } catch {
    updateTicketState(ticket.id, "blocked", { questions: `Planning failed: ${planResult.stderr}` });
    addNotification(ticket.id, "blocked", `Planning failed for #${issue.number}`);
    return NextResponse.json({ error: "Planning failed", detail: planResult.stderr }, { status: 500 });
  }

  if (plan.status === "has_doubts") {
    const doubtsText = (plan.doubts ?? []).join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: doubtsText });
    addNotification(ticket.id, "needs_clarification", `Planning raised doubts for #${issue.number}`);
    return NextResponse.json({ state: "needs_clarification" });
  }

  const summary = plan.summary ?? "";
  const prUrl = plan.pr_url ?? "";
  updateTicketState(ticket.id, "plan_ready", { plan_summary: summary, pr_url: prUrl });
  addNotification(ticket.id, "plan_ready", `Plan ready for #${issue.number}${prUrl ? ` — ${prUrl}` : ""}`);

  try {
    postIssueComment(repo, issue.number, `## Automation: Plan Ready\n\nA draft PR with the plan has been created: ${prUrl}\n\nReview the OpenSpec artifacts in the PR, then approve on the **Automation Dashboard** to start implementation.`);
  } catch (err) { console.error(`Failed to post plan-ready comment for #${issue_number}:`, err); }

  return NextResponse.json({ state: "plan_ready", pr_url: prUrl });
}
