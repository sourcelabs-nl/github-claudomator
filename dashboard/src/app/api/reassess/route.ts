import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue, postIssueComment, getIssueCommentBody, updateIssueComment } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { formatAssessmentSummary, formatAssessmentComment } from "@/lib/assessment";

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

  if (assessment.status === "rejected") {
    const reason = assessment.reason ?? "Bug report appears invalid";
    const evidence = (assessment.evidence ?? []).map((e: string) => `\`${e}\``).join(", ");
    const rejectionSummary = `**Rejected:** ${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
    updateTicketState(ticket.id, "assessed", { assessment_summary: rejectionSummary });
    addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} rejected: ${reason.slice(0, 100)}`);
    return NextResponse.json({ state: "assessed" });
  }

  if (assessment.status === "needs_clarification") {
    const questionsText = assessment.questions.join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
    addNotification(ticket.id, "needs_clarification", `Ticket #${ticket.issue_number} still needs clarification`);

    try {
      const commentBody = `## Automation: Still Needs Clarification\n\n${assessment.questions.map((q: string) => `- [ ] ${q}`).join("\n")}`;
      const commentId = postIssueComment(repo, issue.number, commentBody);
      if (commentId) {
        updateTicketState(ticket.id, "needs_clarification", { clarification_comment_id: commentId });
      }
    } catch (err) { console.error(`Failed to post clarification comment for #${ticket.issue_number}:`, err); }

    return NextResponse.json({ state: "needs_clarification" });
  }

  // Clear — mark as assessed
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
