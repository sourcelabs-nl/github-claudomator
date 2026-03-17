import { NextRequest } from "next/server";
import { updateTicketState, addNotification } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { cleanupWorktree } from "@/lib/runner";
import { parseTicketRequest } from "@/lib/route-helpers";
import { NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket } = parsed;

  const target = getTargetForRepo(ticket.repo);

  await cleanupWorktree(ticket.issue_number, ticket.title, target.repo);

  updateTicketState(ticket.id, "dismissed");
  addNotification(ticket.id, "dismissed", `Dismissed #${ticket.issue_number} — ${ticket.title}`);

  return NextResponse.json({ ok: true });
}
