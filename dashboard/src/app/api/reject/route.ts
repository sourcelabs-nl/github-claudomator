import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification } from "@/lib/db";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  updateTicketState(ticket.id, "rejected");
  addNotification(ticket.id, "rejected", `Plan rejected for #${ticket.issue_number}`);

  return NextResponse.json({ ok: true });
}
