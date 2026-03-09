import { NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets, postIssueComment, moveProjectItem } from "@/lib/github";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  if (ticket.state !== "assessed") {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', not 'assessed'` }, { status: 400 });
  }

  const config = getConfig();
  const { repo, project_number, columns } = config.target;

  // Fetch issue data from GitHub
  let issues;
  try {
    issues = fetchReadyTickets(repo, project_number, columns.ready);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch tickets", detail: String(err) }, { status: 500 });
  }

  const issue = issues.find((i) => i.number === ticket.issue_number);
  if (!issue) {
    updateTicketState(ticket.id, "blocked", { questions: "Issue not found in Ready column" });
    return NextResponse.json({ error: `Issue #${ticket.issue_number} not found in Ready column` }, { status: 404 });
  }

  updateTicketState(ticket.id, "planning");
  addNotification(ticket.id, "planning", `Planning ticket #${ticket.issue_number}: ${ticket.title}`);
  appendStageDivider(ticket.id, "Planning");

  // Move to "In Progress" on the project board
  if (issue.projectItemId) {
    try {
      moveProjectItem(repo, project_number, issue.projectItemId, columns.in_progress);
    } catch (err) {
      console.error(`Failed to move project item to "${columns.in_progress}":`, err);
      addNotification(ticket.id, "planning", `Warning: failed to move #${ticket.issue_number} to "${columns.in_progress}" on project board`);
    }
  } else {
    console.error(`No projectItemId found for issue #${issue.number}`);
    addNotification(ticket.id, "planning", `Warning: no project item ID found for #${ticket.issue_number}, could not move on project board`);
  }

  const planResult = await runScript("plan-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
    ticket.plan_summary ?? "",
  ], { REPO: repo }, ticket.id);

  // The script outputs JSON via jq at the end, but git/gh output may precede it in stdout.
  // Extract the last JSON block from stdout.
  let plan;
  try {
    const lastJsonStart = planResult.stdout.lastIndexOf("\n{");
    const jsonStr = lastJsonStart >= 0
      ? planResult.stdout.slice(lastJsonStart)
      : planResult.stdout;
    plan = JSON.parse(jsonStr.trim());
  } catch {
    const errorDetail = [
      planResult.stderr && `stderr: ${planResult.stderr}`,
      planResult.stdout && `stdout: ${planResult.stdout.slice(0, 2000)}`,
      `exit code: ${planResult.exitCode}`,
    ].filter(Boolean).join("\n\n");
    updateTicketState(ticket.id, "blocked", { questions: `Planning failed:\n\n${errorDetail}` });
    addNotification(ticket.id, "blocked", `Planning failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: "Planning failed", detail: errorDetail }, { status: 500 });
  }

  if (plan.status === "error") {
    updateTicketState(ticket.id, "blocked", { questions: `Planning error: ${plan.error}` });
    addNotification(ticket.id, "blocked", `Planning failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: plan.error }, { status: 500 });
  }

  if (plan.status === "has_doubts") {
    const doubtsText = (plan.doubts ?? []).join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: doubtsText });
    addNotification(ticket.id, "needs_clarification", `Planning raised doubts for #${ticket.issue_number}`);
    try {
      postIssueComment(repo, issue.number, `Automation: Planning paused — needs clarification\n\n${doubtsText}`);
    } catch (err) { console.error(`Failed to post doubts comment for #${ticket.issue_number}:`, err); }
    return NextResponse.json({ state: "needs_clarification" });
  }

  if (plan.status === "needs_clarification") {
    const questionsText = (plan.questions ?? []).join("\n- ");
    const fullText = `- ${questionsText}`;
    updateTicketState(ticket.id, "needs_clarification", { questions: fullText });
    addNotification(ticket.id, "needs_clarification", `Planning needs clarification for #${ticket.issue_number}`);
    try {
      postIssueComment(repo, issue.number, `Automation: Planning paused — needs clarification\n\n${fullText}`);
    } catch (err) { console.error(`Failed to post clarification comment for #${ticket.issue_number}:`, err); }
    return NextResponse.json({ state: "needs_clarification" });
  }

  const summary = plan.summary ?? "";
  const prUrl = plan.pr_url ?? "";
  updateTicketState(ticket.id, "plan_ready", { plan_summary: summary, pr_url: prUrl });
  addNotification(ticket.id, "plan_ready", `Plan ready for #${ticket.issue_number}${prUrl ? ` — ${prUrl}` : ""}`);

  try {
    postIssueComment(repo, issue.number, `Automation: Plan Ready\n\nA draft PR with the plan has been created: ${prUrl}\n\nReview the OpenSpec artifacts in the PR, then approve on the Automation Dashboard to start implementation.`);
  } catch (err) { console.error(`Failed to post plan-ready comment for #${ticket.issue_number}:`, err); }

  return NextResponse.json({ state: "plan_ready", pr_url: prUrl });
}
