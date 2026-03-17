import { NextRequest, NextResponse } from "next/server";
import { updateTicketState, addNotification } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { cleanupWorktree } from "@/lib/runner";
import { parseTicketRequest } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket } = parsed;

  const target = getTargetForRepo(ticket.repo);

  await cleanupWorktree(ticket.issue_number, ticket.title, target.repo);

  updateTicketState(ticket.id, "archived");
  addNotification(ticket.id, "archived", `Archived #${ticket.issue_number} — ${ticket.title}`);

  return NextResponse.json({ ok: true });
}
