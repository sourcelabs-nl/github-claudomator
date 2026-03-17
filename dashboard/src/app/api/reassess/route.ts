import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue, postIssueComment, getIssueCommentBody, updateIssueComment } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { processAssessmentResult } from "@/lib/assessment";

export async function POST(req: NextRequest) {
  const { id, feedback } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const target = getTargetForRepo(ticket.repo);
  const repo = target.repo;

  // Post user feedback as a GitHub comment before re-fetching
  if (feedback && typeof feedback === "string" && feedback.trim()) {
    // Check off all items in the clarification comment
    if (ticket.clarification_comment_id) {
      try {
        const body = getIssueCommentBody(repo, ticket.clarification_comment_id);
        if (body) {
          const updatedBody = body.replace(/- \[ \]/g, "- [x]");
          if (updatedBody !== body) {
            updateIssueComment(repo, ticket.clarification_comment_id, updatedBody);
          }
        }
      } catch (err) { console.error(`Failed to update clarification comment for #${ticket.issue_number}:`, err); }
    }

    try {
      const commentBody = `## Automation: User Feedback\n\n${feedback.trim()}`;
      postIssueComment(repo, ticket.issue_number, commentBody);
    } catch (err) { console.error(`Failed to post feedback comment for #${ticket.issue_number}:`, err); }
  }

  // Re-fetch the issue to get latest comments (including the feedback we just posted)
  let issue;
  try {
    issue = fetchIssue(repo, ticket.issue_number);
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch issue data", detail: String(err) }, { status: 500 });
  }

  const feedbackExtra = feedback?.trim() ? { feedback: feedback.trim() } : {};
  updateTicketState(ticket.id, "assessing", feedbackExtra);
  addNotification(ticket.id, "assessing", `Re-assessing ticket #${ticket.issue_number}`);
  appendStageDivider(ticket.id, "Re-assessment");

  const assessResult = await runScript("assess-ticket.sh", [
    String(issue.number),
    issue.title,
    issue.body,
    JSON.stringify(issue.comments),
  ], { REPO: repo }, ticket.id);

  let assessment;
  try {
    assessment = parseLastJson(assessResult.stdout);
    if (assessment.status !== "clear" && assessment.status !== "needs_clarification" && assessment.status !== "rejected") {
      throw new Error(`Unexpected assessment status: ${JSON.stringify(assessment).slice(0, 200)}`);
    }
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
