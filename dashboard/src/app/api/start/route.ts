import { NextRequest, NextResponse } from "next/server";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue, moveToInProgress } from "@/lib/github";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { processPlanResult } from "@/lib/planning";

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
  moveToInProgress(repo, project_number, ticket.issue_number, columns.in_progress, ticket.id, "planning");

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

  const result = processPlanResult({
    plan,
    planResult,
    ticketId: ticket.id,
    issueNumber: issue.number,
    repo,
  });

  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }
  return NextResponse.json({ state: result.state, ...(result.pr_url ? { pr_url: result.pr_url } : {}) });
}
