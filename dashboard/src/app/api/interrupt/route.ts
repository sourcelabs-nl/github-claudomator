import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendTicketLog } from "@/lib/db";
import { interruptScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const activeStates = ["assessing", "planning", "implementing"];
  if (!activeStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', not in an active state` }, { status: 400 });
  }

  const killed = interruptScript(ticket.id);
  if (!killed) {
    return NextResponse.json({ error: "No running process found for this ticket" }, { status: 404 });
  }

  appendTicketLog(ticket.id, "stderr", "\n--- Interrupted by user ---\n");
  updateTicketState(ticket.id, "blocked", { questions: "Interrupted by user" });
  addNotification(ticket.id, "blocked", `Ticket #${ticket.issue_number} interrupted by user`);

  return NextResponse.json({ ok: true });
}
