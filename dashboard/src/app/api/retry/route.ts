import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id, instructions } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  const allowedStates = ["blocked", "implementing", "pr_created"];
  if (!allowedStates.includes(ticket.state)) {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected one of: ${allowedStates.join(", ")}` }, { status: 400 });
  }

  updateTicketState(ticket.id, "implementing");
  addNotification(ticket.id, "implementing", `Retrying implementation for #${ticket.issue_number}`);

  const config = getConfig();
  appendStageDivider(ticket.id, "Retry Implementation");

  runScript("implement-ticket.sh", [
    String(ticket.issue_number),
    ticket.title,
    ...(instructions ? [String(instructions)] : []),
  ], { REPO: config.target.repo }, ticket.id).then((result) => {
    let impl;
    try {
      const lastJsonStart = result.stdout.lastIndexOf("\n{");
      const jsonStr = lastJsonStart >= 0
        ? result.stdout.slice(lastJsonStart)
        : result.stdout;
      impl = JSON.parse(jsonStr.trim());
    } catch {
      updateTicketState(ticket.id, "blocked", { questions: `Implementation failed: ${result.stderr || result.stdout.slice(0, 2000)}` });
      addNotification(ticket.id, "blocked", `Implementation retry failed for #${ticket.issue_number}`);
      return;
    }

    if (impl.status === "success" && impl.pr_url) {
      updateTicketState(ticket.id, "pr_created", { pr_url: impl.pr_url, plan_summary: impl.summary ?? "" });
      addNotification(ticket.id, "pr_created", `PR created for #${ticket.issue_number}: ${impl.pr_url}`);
    } else {
      updateTicketState(ticket.id, "blocked", { questions: impl.error ?? "Unknown error" });
      addNotification(ticket.id, "blocked", `Implementation retry blocked for #${ticket.issue_number}`);
    }
  });

  return NextResponse.json({ ok: true, message: "Implementation retry triggered" });
}
