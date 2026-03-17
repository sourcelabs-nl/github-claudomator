import { NextRequest, NextResponse } from "next/server";
import { updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { getIssueCommentBody, safePostComment, safeUpdateComment, feedbackCommentBody } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { processAssessmentResult, validateAssessmentStatus, assessmentScriptArgs } from "@/lib/assessment";
import { parseTicketRequest, fetchIssueOrError } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket, body } = parsed;

  const feedback = body.feedback as string | undefined;
  const target = getTargetForRepo(ticket.repo);
  const repo = target.repo;

  // Post user feedback as a GitHub comment before re-fetching
  if (feedback && typeof feedback === "string" && feedback.trim()) {
    // Check off all items in the clarification comment
    if (ticket.clarification_comment_id) {
      const commentBody = getIssueCommentBody(repo, ticket.clarification_comment_id);
      if (commentBody) {
        const updatedBody = commentBody.replace(/- \[ \]/g, "- [x]");
        if (updatedBody !== commentBody) {
          safeUpdateComment(repo, ticket.clarification_comment_id, updatedBody);
        }
      }
    }

    safePostComment(repo, ticket.issue_number, feedbackCommentBody(feedback));
  }

  // Re-fetch the issue to get latest comments (including the feedback we just posted)
  const fetched = fetchIssueOrError(repo, ticket.issue_number);
  if (fetched.error) return fetched.error;
  const { issue } = fetched;

  const feedbackExtra = feedback?.trim() ? { feedback: feedback.trim() } : {};
  updateTicketState(ticket.id, "assessing", feedbackExtra);
  addNotification(ticket.id, "assessing", `Re-assessing ticket #${ticket.issue_number}`);
  if (feedback?.trim()) {
    appendStageDivider(ticket.id, `Restart Assess: "${feedback.trim()}"`);
  } else {
    appendStageDivider(ticket.id, "Re-assessment");
  }

  const assessResult = await runScript("assess-ticket.sh", assessmentScriptArgs(issue), { REPO: repo }, ticket.id);

  let assessment;
  try {
    assessment = parseLastJson(assessResult.stdout);
    validateAssessmentStatus(assessment);
  } catch (err) {
    console.error(`Re-assessment parse/validation failed for #${ticket.issue_number}:`, err);
    updateTicketState(ticket.id, "blocked", { questions: `Re-assessment failed: ${assessResult.stderr || String(err)}` });
    addNotification(ticket.id, "blocked", `Re-assessment failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: "Assessment failed" }, { status: 500 });
  }

  const state = processAssessmentResult({
    assessment,
    ticketId: ticket.id,
    issueNumber: issue.number,
    repo,
    existingAssessmentCommentId: ticket.assessment_comment_id,
    clarificationLabel: "Still Needs Clarification",
    postRejectionComment: false,
  });

  return NextResponse.json({ state });
}
