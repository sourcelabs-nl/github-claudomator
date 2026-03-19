import { NextRequest, NextResponse } from "next/server";
import { updateTicketState, addNotification, appendStageDivider, appendTicketLog } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { moveToInProgress } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { processImplementationResult } from "@/lib/implementation";
import { parseTicketRequest } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket, body } = parsed;

  const instructions = body.instructions as string | undefined;

  if (ticket.state !== "planned" && ticket.state !== "assessed") {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected 'planned' or 'assessed'` }, { status: 400 });
  }

  const directImplement = ticket.state === "assessed";

  if (!directImplement) {
    updateTicketState(ticket.id, "approved");
    addNotification(ticket.id, "approved", `Plan approved for #${ticket.issue_number}`);
  }

  // Trigger implementation asynchronously
  updateTicketState(ticket.id, "implementing");
  addNotification(ticket.id, "implementing", `${directImplement ? "Direct implementation" : "Implementation"} started for #${ticket.issue_number}`);

  const target = getTargetForRepo(ticket.repo);
  appendStageDivider(ticket.id, "Implementation");
  if (instructions?.trim()) {
    appendTicketLog(ticket.id, "stderr", `User instructions: ${instructions.trim()}\n`);
  }

  // Move to "In Progress" on the project board
  moveToInProgress(target.repo, target.project_number, ticket.issue_number, target.columns.in_progress, ticket.id, "implementing");

  const scriptArgs = [
    String(ticket.issue_number),
    ticket.title,
    ...(instructions ? [String(instructions)] : []),
  ];
  const scriptEnv: Record<string, string> = { REPO: target.repo };
  if (directImplement && ticket.assessment_summary) {
    scriptEnv.ASSESSMENT_SUMMARY = ticket.assessment_summary;
  }

  runScript("implement-ticket.sh", scriptArgs, scriptEnv, ticket.id).then((result) => {
    processImplementationResult({
      result,
      ticketId: ticket.id,
      issueNumber: ticket.issue_number,
      repo: target.repo,
    });
  });

  return NextResponse.json({ ok: true, message: "Implementation triggered" });
}
