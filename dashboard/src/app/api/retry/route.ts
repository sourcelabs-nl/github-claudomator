import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue, postIssueComment, updateIssueComment } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { formatAssessmentSummary, formatAssessmentComment } from "@/lib/assessment";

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

  if (assessment.status === "rejected") {
    const reason = assessment.reason ?? "Bug report appears invalid";
    const evidence = (assessment.evidence ?? []).map((e: string) => `\`${e}\``).join(", ");
    const rejectionSummary = `**Rejected:** ${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
    updateTicketState(ticket.id, "assessed", { assessment_summary: rejectionSummary });
    addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} rejected: ${reason.slice(0, 100)}`);

    try {
      const commentBody = `## Automation: Bug Report Rejected\n\n${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
      if (ticket.assessment_comment_id) {
        updateIssueComment(repo, ticket.assessment_comment_id, commentBody);
      } else {
        const commentId = postIssueComment(repo, ticket.issue_number, commentBody);
        if (commentId) {
          updateTicketState(ticket.id, "assessed", { assessment_comment_id: commentId });
        }
      }
    } catch (err) { console.error(`Failed to post rejection comment for #${ticket.issue_number}:`, err); }

    return NextResponse.json({ state: "assessed" });
  }

  if (assessment.status === "needs_clarification") {
    const questionsText = assessment.questions.join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
    addNotification(ticket.id, "needs_clarification", `Ticket #${ticket.issue_number} needs clarification`);

    try {
      const commentBody = `## Automation: Needs Clarification\n\n${assessment.questions.map((q: string) => `- [ ] ${q}`).join("\n")}`;
      const commentId = postIssueComment(repo, issue.number, commentBody);
      if (commentId) {
        updateTicketState(ticket.id, "needs_clarification", { clarification_comment_id: commentId });
      }
    } catch (err) { console.error(`Failed to post clarification comment for #${ticket.issue_number}:`, err); }

    return NextResponse.json({ state: "needs_clarification" });
  }

  const summary = formatAssessmentSummary(assessment);
  updateTicketState(ticket.id, "assessed", { assessment_summary: summary, complexity: assessment.complexity });
  addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} assessed and ready`);

  try {
    const commentBody = formatAssessmentComment(assessment);
    if (ticket.assessment_comment_id) {
      updateIssueComment(repo, ticket.assessment_comment_id, commentBody);
    } else {
      const commentId = postIssueComment(repo, ticket.issue_number, commentBody);
      if (commentId) {
        updateTicketState(ticket.id, "assessed", { assessment_comment_id: commentId });
      }
    }
  } catch (err) { console.error(`Failed to post/update assessment comment for #${ticket.issue_number}:`, err); }

  return NextResponse.json({ state: "assessed" });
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

  if (plan.status === "error") {
    updateTicketState(ticket.id, "blocked", { questions: `Planning error: ${plan.error}` });
    addNotification(ticket.id, "blocked", `Planning retry failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: plan.error }, { status: 500 });
  }

  if (plan.status === "has_doubts" || plan.status === "needs_clarification") {
    const questionsText = (plan.doubts ?? plan.questions ?? []).join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
    addNotification(ticket.id, "needs_clarification", `Planning raised doubts for #${ticket.issue_number}`);
    try {
      postIssueComment(repo, issue.number, `Automation: Planning paused — needs clarification\n\n${questionsText}`);
    } catch (err) { console.error(`Failed to post doubts comment for #${ticket.issue_number}:`, err); }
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
    let impl;
    try {
      impl = parseLastJson(result.stdout);
    } catch {
      updateTicketState(ticket.id, "blocked", { questions: `Implementation failed: ${result.stderr || result.stdout.slice(0, 2000)}` });
      addNotification(ticket.id, "blocked", `Implementation retry failed for #${ticket.issue_number}`);
      return;
    }

    if (impl.status === "success" && impl.pr_url) {
      updateTicketState(ticket.id, "implemented", { pr_url: impl.pr_url, implementation_summary: impl.summary ?? "" });
      addNotification(ticket.id, "implemented", `PR created for #${ticket.issue_number}: ${impl.pr_url}`);
    } else {
      updateTicketState(ticket.id, "blocked", { questions: impl.error ?? "Unknown error" });
      addNotification(ticket.id, "blocked", `Implementation retry blocked for #${ticket.issue_number}`);
    }
  });

  return NextResponse.json({ ok: true, message: "Implementation retry triggered" });
}
