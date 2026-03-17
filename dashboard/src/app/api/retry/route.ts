import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue, updateIssueComment } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { processAssessmentResult } from "@/lib/assessment";
import { processPlanResult } from "@/lib/planning";
import { processImplementationResult } from "@/lib/implementation";

function inferRetryStage(ticket: { pr_url: string | null; plan_summary: string | null; implementation_summary: string | null }): "assess" | "plan" | "implement" {
  if (ticket.pr_url || ticket.implementation_summary) return "implement";
  if (ticket.plan_summary) return "plan";
  return "assess";
}

export async function POST(req: NextRequest) {
  const { id, instructions } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  const allowedStates = ["blocked", "implementing", "implemented", "plan_ready"];
  if (!allowedStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected one of: ${allowedStates.join(", ")}` }, { status: 400 });
  }

  const target = getTargetForRepo(ticket.repo);
  const stage = inferRetryStage(ticket);

  if (stage === "assess") {
    return retryAssess(ticket, target.repo, instructions);
  } else if (stage === "plan") {
    return retryPlan(ticket, target.repo, instructions);
  } else {
    return retryImplement(ticket, target.repo, instructions);
  }
}

async function retryAssess(
  ticket: { id: number; issue_number: number; repo: string; title: string; assessment_comment_id: number | null },
  repo: string,
  _instructions?: string
) {
  let issue;
  try {
    issue = fetchIssue(repo, ticket.issue_number);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch issue", detail: String(err) }, { status: 500 });
  }

  updateTicketState(ticket.id, "assessing");
  addNotification(ticket.id, "assessing", `Retrying assessment for #${ticket.issue_number}`);
  appendStageDivider(ticket.id, "Retry Assessment");

  const assessResult = await runScript("assess-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
    JSON.stringify(issue.comments),
  ], { REPO: repo }, ticket.id);

  let assessment;
  try {
    assessment = parseLastJson(assessResult.stdout);
  } catch {
    updateTicketState(ticket.id, "blocked", { questions: `Assessment failed: ${assessResult.stderr}` });
    addNotification(ticket.id, "blocked", `Assessment retry failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: "Assessment failed" }, { status: 500 });
  }

  const state = processAssessmentResult({
    assessment,
    ticketId: ticket.id,
    issueNumber: ticket.issue_number,
    repo,
    existingAssessmentCommentId: ticket.assessment_comment_id,
  });

  return NextResponse.json({ state });
}

async function retryPlan(
  ticket: { id: number; issue_number: number; repo: string; title: string; plan_summary: string | null; assessment_summary: string | null },
  repo: string,
  _instructions?: string
) {
  let issue;
  try {
    issue = fetchIssue(repo, ticket.issue_number);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch issue", detail: String(err) }, { status: 500 });
  }

  updateTicketState(ticket.id, "planning");
  addNotification(ticket.id, "planning", `Retrying planning for #${ticket.issue_number}`);
  appendStageDivider(ticket.id, "Retry Planning");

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
    addNotification(ticket.id, "blocked", `Planning retry failed for #${ticket.issue_number}`);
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

async function retryImplement(
  ticket: { id: number; issue_number: number; repo: string; title: string; plan_summary: string | null; assessment_summary: string | null },
  repo: string,
  instructions?: string
) {
  updateTicketState(ticket.id, "implementing");
  addNotification(ticket.id, "implementing", `Retrying implementation for #${ticket.issue_number}`);
  appendStageDivider(ticket.id, "Retry Implementation");

  const env: Record<string, string> = { REPO: repo };
  if (!ticket.plan_summary && ticket.assessment_summary) {
    env.ASSESSMENT_SUMMARY = ticket.assessment_summary;
  }

  runScript("implement-ticket.sh", [
    String(ticket.issue_number),
    ticket.title,
    ...(instructions ? [String(instructions)] : []),
  ], env, ticket.id).then((result) => {
    processImplementationResult({
      result,
      ticketId: ticket.id,
      issueNumber: ticket.issue_number,
    });
  });

  return NextResponse.json({ ok: true, message: "Implementation retry triggered" });
}
