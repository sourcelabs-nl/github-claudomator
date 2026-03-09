import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets, postIssueComment, getIssueCommentBody, updateIssueComment } from "@/lib/github";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id, feedback } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const config = getConfig();

  // Post user feedback as a GitHub comment before re-fetching
  if (feedback && typeof feedback === "string" && feedback.trim()) {
    // Check off all items in the clarification comment
    if (ticket.clarification_comment_id) {
      try {
        const body = getIssueCommentBody(config.target.repo, ticket.clarification_comment_id);
        if (body) {
          const updatedBody = body.replace(/- \[ \]/g, "- [x]");
          if (updatedBody !== body) {
            updateIssueComment(config.target.repo, ticket.clarification_comment_id, updatedBody);
          }
        }
      } catch { /* best effort */ }
    }

    try {
      const commentBody = `## Automation: User Feedback\n\n${feedback.trim()}`;
      postIssueComment(config.target.repo, ticket.issue_number, commentBody);
    } catch { /* best effort */ }
  }

  // Re-fetch the issue to get latest comments (including the feedback we just posted)
  let issues;
  try {
    issues = fetchReadyTickets(config.target.repo, config.target.project_number, config.target.columns.ready);
  } catch {
    return NextResponse.json({ error: "Failed to fetch issue data" }, { status: 500 });
  }

  const issue = issues.find((i) => i.number === ticket.issue_number);
  if (!issue) {
    return NextResponse.json({ error: "Issue not found in Ready column" }, { status: 404 });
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
  ], { REPO: config.target.repo }, ticket.id);

  let assessment;
  try {
    assessment = JSON.parse(assessResult.stdout.trim());
  } catch {
    updateTicketState(ticket.id, "blocked", { questions: `Re-assessment failed: ${assessResult.stderr}` });
    addNotification(ticket.id, "blocked", `Re-assessment failed for #${ticket.issue_number}`);
    return NextResponse.json({ error: "Assessment failed" }, { status: 500 });
  }

  if (assessment.status === "needs_clarification") {
    const questionsText = assessment.questions.join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
    addNotification(ticket.id, "needs_clarification", `Ticket #${ticket.issue_number} still needs clarification`);

    try {
      const commentBody = `## Automation: Still Needs Clarification\n\n${assessment.questions.map((q: string) => `- [ ] ${q}`).join("\n")}`;
      const commentId = postIssueComment(config.target.repo, issue.number, commentBody);
      if (commentId) {
        updateTicketState(ticket.id, "needs_clarification", { clarification_comment_id: commentId });
      }
    } catch { /* best effort */ }

    return NextResponse.json({ state: "needs_clarification" });
  }

  // Clear — mark as assessed
  const summary = assessment.summary ?? "";
  updateTicketState(ticket.id, "assessed", { plan_summary: summary });
  addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} assessed and ready`);

  return NextResponse.json({ state: "assessed" });
}
