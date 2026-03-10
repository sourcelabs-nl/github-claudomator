import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { postIssueComment, findProjectItemId, moveProjectItem } from "@/lib/github";
import { runScript } from "@/lib/runner";

export async function POST(req: NextRequest) {
  const { id, instructions } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  if (ticket.state !== "plan_ready") {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', not 'plan_ready'` }, { status: 400 });
  }

  updateTicketState(ticket.id, "approved");
  addNotification(ticket.id, "approved", `Plan approved for #${ticket.issue_number}`);

  // Trigger implementation asynchronously
  updateTicketState(ticket.id, "implementing");
  addNotification(ticket.id, "implementing", `Implementation started for #${ticket.issue_number}`);

  const config = getConfig();
  appendStageDivider(ticket.id, "Implementation");

  // Move to "In Progress" on the project board
  try {
    const itemId = findProjectItemId(config.target.repo, config.target.project_number, ticket.issue_number);
    if (itemId) {
      moveProjectItem(config.target.repo, config.target.project_number, itemId, config.target.columns.in_progress);
      console.log(`Moved issue #${ticket.issue_number} to "${config.target.columns.in_progress}"`);
    } else {
      console.error(`No project item found for issue #${ticket.issue_number}`);
      addNotification(ticket.id, "implementing", `Warning: no project item found for #${ticket.issue_number}, could not move on project board`);
    }
  } catch (err) {
    console.error(`Failed to move project item to "${config.target.columns.in_progress}":`, err);
    addNotification(ticket.id, "implementing", `Warning: failed to move #${ticket.issue_number} to "${config.target.columns.in_progress}" on project board`);
  }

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
      addNotification(ticket.id, "blocked", `Implementation failed for #${ticket.issue_number}`);
      return;
    }

    if (impl.status === "success" && impl.pr_url) {
      updateTicketState(ticket.id, "pr_created", { pr_url: impl.pr_url, implementation_summary: impl.summary ?? "" });
      addNotification(ticket.id, "pr_created", `PR created for #${ticket.issue_number}: ${impl.pr_url}`);
      try {
        postIssueComment(config.target.repo, ticket.issue_number, `Automation: Implementation complete. PR is ready for review: ${impl.pr_url}`);
      } catch (err) { console.error(`Failed to post implementation comment for #${ticket.issue_number}:`, err); }
    } else {
      updateTicketState(ticket.id, "blocked", { questions: impl.error ?? "Unknown error" });
      addNotification(ticket.id, "blocked", `Implementation blocked for #${ticket.issue_number}`);
    }
  });

  return NextResponse.json({ ok: true, message: "Implementation triggered" });
}
