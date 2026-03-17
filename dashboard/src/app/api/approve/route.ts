import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketState, addNotification, appendStageDivider } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { postIssueComment, findProjectItemId, moveProjectItem } from "@/lib/github";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";

export async function POST(req: NextRequest) {
  const { id, instructions } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  if (ticket.state !== "plan_ready" && ticket.state !== "assessed") {
    return NextResponse.json({ error: `Ticket is in state '${ticket.state}', expected 'plan_ready' or 'assessed'` }, { status: 400 });
  }

  const directImplement = ticket.state === "assessed";

  if (!directImplement) {
    updateTicketState(ticket.id, "approved");
    addNotification(ticket.id, "approved", `Plan approved for #${ticket.issue_number}`);
  }

  // Trigger implementation asynchronously
  updateTicketState(ticket.id, "implementing");
  addNotification(ticket.id, "implementing", `${directImplement ? "Direct implementation" : "Implementation"} started for #${ticket.issue_number}`);

  const target = getTargetForRepo(ticket.repo);
  appendStageDivider(ticket.id, "Implementation");

  // Move to "In Progress" on the project board
  try {
    const itemId = findProjectItemId(target.repo, target.project_number, ticket.issue_number);
    if (itemId) {
      moveProjectItem(target.repo, target.project_number, itemId, target.columns.in_progress);
      console.log(`Moved issue #${ticket.issue_number} to "${target.columns.in_progress}"`);
    } else {
      console.error(`No project item found for issue #${ticket.issue_number}`);
      addNotification(ticket.id, "implementing", `Warning: no project item found for #${ticket.issue_number}, could not move on project board`);
    }
  } catch (err) {
    console.error(`Failed to move project item to "${target.columns.in_progress}":`, err);
    addNotification(ticket.id, "implementing", `Warning: failed to move #${ticket.issue_number} to "${target.columns.in_progress}" on project board`);
  }

  const scriptArgs = [
    String(ticket.issue_number),
    ticket.title,
    ...(instructions ? [String(instructions)] : []),
  ];
  const scriptEnv: Record<string, string> = { REPO: target.repo };
  if (directImplement && ticket.assessment_summary) {
    scriptEnv.ASSESSMENT_SUMMARY = ticket.assessment_summary;
  }

  runScript("implement-ticket.sh", scriptArgs, scriptEnv, ticket.id).then((result) => {
    let impl;
    try {
      impl = parseLastJson(result.stdout);
    } catch {
      updateTicketState(ticket.id, "blocked", { questions: `Implementation failed: ${result.stderr || result.stdout.slice(0, 2000)}` });
      addNotification(ticket.id, "blocked", `Implementation failed for #${ticket.issue_number}`);
      return;
    }

    if (impl.status === "success" && impl.pr_url) {
      updateTicketState(ticket.id, "implemented", { pr_url: impl.pr_url, implementation_summary: impl.summary ?? "" });
      addNotification(ticket.id, "implemented", `PR created for #${ticket.issue_number}: ${impl.pr_url}`);
      try {
        postIssueComment(target.repo, ticket.issue_number, `Automation: Implementation complete. PR is ready for review: ${impl.pr_url}`);
      } catch (err) { console.error(`Failed to post implementation comment for #${ticket.issue_number}:`, err); }
    } else {
      updateTicketState(ticket.id, "blocked", { questions: impl.error ?? "Unknown error" });
      addNotification(ticket.id, "blocked", `Implementation blocked for #${ticket.issue_number}`);
    }
  });

  return NextResponse.json({ ok: true, message: "Implementation triggered" });
}
