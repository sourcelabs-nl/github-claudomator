import { NextRequest, NextResponse } from "next/server";
import { updateTicketState, addNotification, appendStageDivider, appendTicketLog } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { runScript } from "@/lib/runner";
import { processImplementationResult } from "@/lib/implementation";
import { parseTicketRequest } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket, body } = parsed;

  const instructions = body.instructions as string | undefined;
  if (!instructions?.trim()) {
    return NextResponse.json({ error: "Instructions are required" }, { status: 400 });
  }

  const allowedStates = ["implemented", "blocked"];
  if (!allowedStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected one of: ${allowedStates.join(", ")}` }, { status: 400 });
  }

  // For blocked tickets, only allow instruct if there's implementation progress (worktree likely exists)
  if (ticket.state === "blocked" && !ticket.pr_url && !ticket.implementation_summary) {
    return NextResponse.json({ error: "Cannot instruct a blocked ticket without implementation progress. Use Restart instead." }, { status: 400 });
  }

  const target = getTargetForRepo(ticket.repo);

  updateTicketState(ticket.id, "implementing");
  addNotification(ticket.id, "implementing", `Running instruction on #${ticket.issue_number}`);
  appendStageDivider(ticket.id, "Instruct");
  appendTicketLog(ticket.id, "stderr", `User instructions: ${instructions.trim()}\n`);

  runScript("instruct-ticket.sh", [
    String(ticket.issue_number),
    ticket.title,
    instructions.trim(),
  ], { REPO: target.repo }, ticket.id).then((result) => {
    processImplementationResult({
      result,
      ticketId: ticket.id,
      issueNumber: ticket.issue_number,
    });
  });

  return NextResponse.json({ ok: true, message: "Instruction triggered" });
}
