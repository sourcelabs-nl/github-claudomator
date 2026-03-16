import { NextRequest, NextResponse } from "next/server";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue, findProjectItemId, postIssueComment, moveProjectItem } from "@/lib/github";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  const allowedStates = ["assessed", "blocked"];
  if (!allowedStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected one of: ${allowedStates.join(", ")}` }, { status: 400 });
  }

  const target = getTargetForRepo(ticket.repo);
  const { repo, project_number, columns } = target;

  // Fetch issue data by number (no longer requires Ready column)
  let issue;
  try {
    issue = fetchIssue(repo, ticket.issue_number);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch issue", detail: String(err) }, { status: 500 });
  }

  updateTicketState(ticket.id, "planning");
  addNotification(ticket.id, "planning", `Planning ticket #${ticket.issue_number}: ${ticket.title}`);
  appendStageDivider(ticket.id, "Planning");

  // Best-effort: move to "In Progress" on the project board
  try {
    const projectItemId = findProjectItemId(repo, project_number, ticket.issue_number);
    if (projectItemId) {
      moveProjectItem(repo, project_number, projectItemId, columns.in_progress);
    }
  } catch (err) {
    console.error(`Failed to move project item to "${columns.in_progress}":`, err);
    addNotification(ticket.id, "planning", `Warning: failed to move #${ticket.issue_number} to "${columns.in_progress}" on project board`);
  }

  const planResult = await runScript("plan-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
    ticket.assessment_summary ?? ticket.plan_summary ?? "",
  ], { REPO: repo }, ticket.id);

  let plan;
  try {
    plan = parseLastJson(planResult.stdout);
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
