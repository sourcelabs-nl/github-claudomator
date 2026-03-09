import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, clearTicketLogs } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const config = getConfig();

  // Run cleanup script
  const result = await runScript("restart-ticket.sh", [
    String(ticket.issue_number),
    ticket.title,
  ], { REPO: config.target.repo });

  if (result.exitCode !== 0) {
    return NextResponse.json({ error: `Cleanup failed: ${result.stderr}` }, { status: 500 });
  }

  // Parse script output for warnings
  let warning: string | undefined;
  try {
    const parsed = JSON.parse(result.stdout.trim());
    warning = parsed.warning;
  } catch (err) { console.error(`Failed to parse restart script output for #${ticket.issue_number}:`, err); }

  // Reset ticket to assessed state
  updateTicketState(ticket.id, "assessed", {
    pr_url: "",
    questions: "",
    feedback: "",
  });
  clearTicketLogs(ticket.id);

  const message = warning
    ? `Restarted #${ticket.issue_number} — ${warning}`
    : `Restarted #${ticket.issue_number} — cleaned up worktree and branch`;
  addNotification(ticket.id, "assessed", message);

  return NextResponse.json({ ok: true, warning });
}
