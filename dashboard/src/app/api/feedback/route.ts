import { NextRequest, NextResponse } from "next/server";
import { updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { safePostComment, feedbackCommentBody } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseTicketRequest } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket, body } = parsed;

  const feedback = body.feedback as string | undefined;
  if (!feedback || typeof feedback !== "string" || !feedback.trim()) {
    return NextResponse.json({ error: "feedback is required" }, { status: 400 });
  }

  const disallowed = ["archived", "dismissed"];
  if (disallowed.includes(ticket.state)) {
    return NextResponse.json({ error: `Cannot add feedback to ${ticket.state} ticket` }, { status: 400 });
  }

  const target = getTargetForRepo(ticket.repo);

  // Post feedback as GitHub comment
  safePostComment(target.repo, ticket.issue_number, feedbackCommentBody(feedback));

  updateTicketState(ticket.id, ticket.state as Parameters<typeof updateTicketState>[1], { feedback: feedback.trim() });
  addNotification(ticket.id, ticket.state, `Feedback posted for #${ticket.issue_number} — launching Claude`);
  appendStageDivider(ticket.id, "User Feedback");

  // Run Claude with the feedback in the ticket's worktree (async)
  runScript("feedback-ticket.sh", [
    String(ticket.issue_number),
    ticket.title,
    feedback.trim(),
  ], { REPO: target.repo }, ticket.id).then((result) => {
    if (result.exitCode !== 0) {
      addNotification(ticket.id, ticket.state, `Feedback run failed for #${ticket.issue_number}: ${result.stderr.slice(0, 200)}`);
    } else {
      addNotification(ticket.id, ticket.state, `Feedback applied for #${ticket.issue_number}`);
    }
  });

  return NextResponse.json({ ok: true });
}
