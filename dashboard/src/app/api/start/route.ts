import { NextRequest, NextResponse } from "next/server";
import { getTargetForRepo } from "@/lib/config";
import { moveToInProgress } from "@/lib/github";
import { updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { processPlanResult, formatScriptErrorDetail } from "@/lib/planning";
import { parseTicketRequest, fetchIssueOrError } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket } = parsed;

  const allowedStates = ["assessed", "blocked"];
  if (!allowedStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected one of: ${allowedStates.join(", ")}` }, { status: 400 });
  }

  const target = getTargetForRepo(ticket.repo);
  const { repo, project_number, columns } = target;

  // Fetch issue data by number (no longer requires Ready column)
  const fetched = fetchIssueOrError(repo, ticket.issue_number);
  if (fetched.error) return fetched.error;
  const { issue } = fetched;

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
    const errorDetail = formatScriptErrorDetail(planResult);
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
