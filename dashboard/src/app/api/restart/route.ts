import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, clearTicketLogs } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { runScript } from "@/lib/runner";
import { findProjectItemId, moveProjectItem } from "@/lib/github";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const target = getTargetForRepo(ticket.repo);

  // Run cleanup script
  const result = await runScript("restart-ticket.sh", [
    String(ticket.issue_number),
    ticket.title,
  ], { REPO: target.repo });

  if (result.exitCode !== 0) {
    return NextResponse.json({ error: `Cleanup failed: ${result.stderr}` }, { status: 500 });
  }

  // Move ticket back to Ready column on project board so scan picks it up
  try {
    const itemId = findProjectItemId(target.repo, target.project_number, ticket.issue_number);
    if (itemId) {
      moveProjectItem(target.repo, target.project_number, itemId, target.columns.ready);
    }
  } catch (err) { console.error(`Failed to move project item back to Ready for #${ticket.issue_number}:`, err); }

  // Reset ticket to queued — clear all state so next scan re-assesses from scratch
  updateTicketState(ticket.id, "queued", {
    pr_url: "",
    questions: "",
    feedback: "",
    assessment_summary: "",
    plan_summary: "",
    implementation_summary: "",
    assessment_comment_id: 0,
    clarification_comment_id: 0,
  });
  clearTicketLogs(ticket.id);

  addNotification(ticket.id, "queued", `Restarted #${ticket.issue_number} — cleaned up worktree, branch, and PR`);

  return NextResponse.json({ ok: true });
}
