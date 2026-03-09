import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification } from "@/lib/db";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  updateTicketState(ticket.id, "archived");
  addNotification(ticket.id, "archived", `Archived #${ticket.issue_number} — ${ticket.title}`);

  return NextResponse.json({ ok: true });
}
