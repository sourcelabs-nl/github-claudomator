import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const target = getTargetForRepo(ticket.repo);

  // Clean up worktree and local branch
  try {
    await runScript("restart-ticket.sh", [
      String(ticket.issue_number),
      ticket.title,
    ], { REPO: target.repo });
  } catch (err) {
    console.error(`Worktree cleanup failed for #${ticket.issue_number}:`, err);
  }

  updateTicketState(ticket.id, "dismissed");
  addNotification(ticket.id, "dismissed", `Dismissed #${ticket.issue_number} — ${ticket.title}`);

  return NextResponse.json({ ok: true });
}
