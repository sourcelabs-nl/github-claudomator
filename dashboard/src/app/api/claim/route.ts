import { NextRequest, NextResponse } from "next/server";
import { getConfig, getTargetForRepo } from "@/lib/config";
import { getTicketByIssueNumberAndRepo, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { postClaimComment, fetchClaimComments, deleteComment, moveToInProgress, assignIssue, fetchIssue } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { processAssessmentResult, validateAssessmentStatus, assessmentScriptArgs } from "@/lib/assessment";
import { checkGitHubHealth } from "@/lib/github";

const CLAIM_WAIT_MS = 3000;

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { issue_number, repo } = body;
  if (!issue_number || !repo) {
    return NextResponse.json({ error: "issue_number and repo are required" }, { status: 400 });
  }

  const ticket = getTicketByIssueNumberAndRepo(issue_number, repo);
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }
  if (ticket.state !== "ready") {
    return NextResponse.json({ error: `Ticket is in '${ticket.state}' state, not 'ready'` }, { status: 400 });
  }

  const config = getConfig();
  const instanceId = config.instance_id;
  const target = getTargetForRepo(repo);

  // Step 1: Post claim comment
  const claimCommentId = postClaimComment(repo, issue_number, instanceId);
  if (!claimCommentId) {
    return NextResponse.json({ error: "Failed to post claim comment" }, { status: 500 });
  }

  // Step 2: Wait for other potential claimants
  await new Promise((resolve) => setTimeout(resolve, CLAIM_WAIT_MS));

  // Step 3: Verify we have the earliest claim
  const claims = fetchClaimComments(repo, issue_number);
  const earliestClaim = claims.reduce((min, c) => (c.id < min.id ? c : min), claims[0]);

  if (earliestClaim && earliestClaim.id !== claimCommentId) {
    // We lost the race — clean up our comment
    deleteComment(repo, claimCommentId);
    // Mark ticket as unavailable locally
    updateTicketState(ticket.id, "unavailable");
    return NextResponse.json(
      { error: `Already claimed by ${earliestClaim.instanceId}`, claimed_by: earliestClaim.instanceId },
      { status: 409 }
    );
  }

  // We won the claim — proceed
  updateTicketState(ticket.id, "assessing", { claimed_by: instanceId, assessment_comment_id: claimCommentId });
  addNotification(ticket.id, "assessing", `Claimed and assessing ticket #${issue_number}`);

  // Best-effort: assign issue and move to In Progress
  const health = checkGitHubHealth([repo]);
  if (health.user) {
    assignIssue(repo, issue_number, health.user);
  }
  moveToInProgress(repo, target.project_number, issue_number, target.columns.in_progress, ticket.id, "assessing");

  // Start assessment in background (don't await — return response immediately)
  assessClaimedTicket(ticket.id, issue_number, repo, claimCommentId);

  return NextResponse.json({ ok: true, claimed_by: instanceId });
}

async function assessClaimedTicket(
  ticketId: number,
  issueNumber: number,
  repo: string,
  claimCommentId: number,
) {
  try {
    appendStageDivider(ticketId, "Assessment");
    const issue = fetchIssue(repo, issueNumber);
    const assessResult = await runScript("assess-ticket.sh", assessmentScriptArgs(issue), { REPO: repo }, ticketId);

    let assessment;
    try {
      assessment = parseLastJson(assessResult.stdout);
      validateAssessmentStatus(assessment);
    } catch (err) {
      console.error(`Assessment parse/validation failed for #${issueNumber}:`, err);
      updateTicketState(ticketId, "blocked", { questions: `Assessment failed: ${assessResult.stderr || String(err)}` });
      addNotification(ticketId, "blocked", `Assessment failed for #${issueNumber}`);
      return;
    }

    processAssessmentResult({
      assessment,
      ticketId,
      issueNumber,
      repo,
      existingAssessmentCommentId: claimCommentId,
    });
  } catch (err) {
    console.error(`Assessment error for #${issueNumber}:`, err);
    updateTicketState(ticketId, "blocked", { questions: `Assessment error: ${String(err)}` });
    addNotification(ticketId, "blocked", `Assessment error for #${issueNumber}`);
  }
}
