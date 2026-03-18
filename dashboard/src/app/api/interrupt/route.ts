import { NextRequest, NextResponse } from "next/server";
import { updateTicketState, addNotification, appendTicketLog } from "@/lib/db";
import { interruptScript, stopDockerContainer } from "@/lib/runner";
import { parseTicketRequest } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket } = parsed;

  const activeStates = ["assessing", "planning", "implementing"];
  if (!activeStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', not in an active state` }, { status: 400 });
  }

  const killed = interruptScript(ticket.id);
  if (!killed) {
    return NextResponse.json({ error: "No running process found for this ticket" }, { status: 404 });
  }

  appendTicketLog(ticket.id, "stderr", "\n--- Interrupted by user ---\n");
  stopDockerContainer(ticket.issue_number, ticket.title);
  updateTicketState(ticket.id, "blocked", { questions: "Interrupted by user" });
  addNotification(ticket.id, "blocked", `Ticket #${ticket.issue_number} interrupted by user`);

  return NextResponse.json({ ok: true });
}
