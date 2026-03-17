import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets, postIssueComment, GitHubIssue } from "@/lib/github";
import { upsertTicket, updateTicketState, updateTicketInfo, addNotification, getDb } from "@/lib/db";
import { runScript } from "@/lib/runner";
import { parseLastJson } from "@/lib/parse-json";
import { formatAssessmentSummary, formatAssessmentComment } from "@/lib/assessment";
import fs from "fs";
import path from "path";

export async function POST() {
  const config = getConfig();
  const allResults = [];
  const allArchived: number[] = [];
  const allTicketsToAssess: { ticket: { id: number; issue_number: number }; issue: GitHubIssue; repo: string }[] = [];

  for (const target of config.targets) {
    const { repo, project_number, columns } = target;

    // Detect OpenSpec availability: check if openspec/ directory exists in the cloned repo
    const repoName = repo.split("/").pop() ?? repo;
    const projectRoot = path.join(process.cwd(), "..");
    const workDir = path.join(projectRoot, "work", repoName);
    const openspecAvailable = fs.existsSync(path.join(workDir, "openspec")) ? "true" : "false";

    let issues: GitHubIssue[];
    try {
      issues = fetchReadyTickets(repo, project_number, columns.ready);
    } catch (err) {
      console.error(`Failed to fetch tickets for ${repo}:`, err);
      allResults.push({ repo, error: String(err) });
      continue;
    }

    // Auto-archive pre-work tickets that are no longer in the Ready column
    const readyIssueNumbers = new Set(issues.map((i) => i.number));
    const preWorkStates = ["queued", "assessing", "assessed", "needs_clarification"];
    const db0 = getDb();
    const preWorkTickets = db0
      .prepare(`SELECT * FROM tickets WHERE repo = ? AND state IN (${preWorkStates.map(() => "?").join(",")})`)
      .all(repo, ...preWorkStates) as { id: number; issue_number: number; state: string }[];

    for (const ticket of preWorkTickets) {
      if (!readyIssueNumbers.has(ticket.issue_number)) {
        updateTicketState(ticket.id, "archived");
        addNotification(ticket.id, "archived", `Auto-archived ticket #${ticket.issue_number} (no longer in Ready column)`);
        allArchived.push(ticket.issue_number);
      }
    }

    for (const issue of issues) {
      const db = getDb();
      const existing = db
        .prepare("SELECT * FROM tickets WHERE issue_number = ? AND repo = ?")
        .get(issue.number, repo) as { id: number; issue_number: number; state: string } | undefined;

      if (existing) {
        updateTicketInfo(existing.id, issue.title, issue.body, openspecAvailable);
        if (existing.state === "queued") {
          allTicketsToAssess.push({ ticket: { id: existing.id, issue_number: existing.issue_number }, issue, repo });
          allResults.push({ repo, issue: issue.number, state: "queued" });
        } else {
          allResults.push({ repo, issue: issue.number, updated: true });
        }
        continue;
      }

      const ticket = upsertTicket(issue.number, repo, issue.title, "queued", issue.body, openspecAvailable);
      addNotification(ticket.id, "queued", `Imported ticket #${issue.number}: ${issue.title}`);
      allResults.push({ repo, issue: issue.number, state: "queued" });
      allTicketsToAssess.push({ ticket, issue, repo });
    }
  }

  // Auto-assess queued tickets (runs in background after response)
  assessTickets(allTicketsToAssess.map(({ ticket, issue, repo }) => ({ ticket, issue, repo })));

  return NextResponse.json({ tickets: allResults, archived: allArchived });
}

async function assessSingleTicket(
  ticket: { id: number; issue_number: number },
  issue: { number: number; title: string; body: string; comments: string[] },
  repo: string
) {
  updateTicketState(ticket.id, "assessing");
  addNotification(ticket.id, "assessing", `Assessing ticket #${ticket.issue_number}`);

  try {
    const assessResult = await runScript("assess-ticket.sh", [
      String(issue.number),
      issue.title,
      issue.body,
      JSON.stringify(issue.comments),
    ], { REPO: repo }, ticket.id);

    let assessment;
    try {
      assessment = parseLastJson(assessResult.stdout);
      if (assessment.status !== "clear" && assessment.status !== "needs_clarification" && assessment.status !== "rejected" && assessment.status !== "assessed") {
        throw new Error(`Unexpected assessment status: ${JSON.stringify(assessment).slice(0, 200)}`);
      }
    } catch (err) {
      console.error(`Assessment parse/validation failed for #${ticket.issue_number}:`, err);
      updateTicketState(ticket.id, "blocked", { questions: `Assessment failed: ${assessResult.stderr || String(err)}` });
      addNotification(ticket.id, "blocked", `Assessment failed for #${ticket.issue_number}`);
      return;
    }

    if (assessment.status === "rejected") {
      const reason = assessment.reason ?? "Bug report appears invalid";
      const evidence = (assessment.evidence ?? []).map((e: string) => `\`${e}\``).join(", ");
      const rejectionSummary = `**Rejected:** ${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
      updateTicketState(ticket.id, "assessed", { assessment_summary: rejectionSummary });
      addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} rejected: ${reason.slice(0, 100)}`);

      try {
        const commentBody = `## Automation: Bug Report Rejected\n\n${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
        const commentId = postIssueComment(repo, issue.number, commentBody);
        if (commentId) {
          updateTicketState(ticket.id, "assessed", { assessment_comment_id: commentId });
        }
      } catch (err) { console.error(`Failed to post rejection comment for #${ticket.issue_number}:`, err); }
    } else if (assessment.status === "needs_clarification") {
      const questionsText = assessment.questions.join("\n");
      updateTicketState(ticket.id, "needs_clarification", { questions: questionsText });
      addNotification(ticket.id, "needs_clarification", `Ticket #${ticket.issue_number} needs clarification`);

      try {
        const commentBody = `## Automation: Needs Clarification\n\n${assessment.questions.map((q: string) => `- [ ] ${q}`).join("\n")}`;
        const commentId = postIssueComment(repo, issue.number, commentBody);
        if (commentId) {
          updateTicketState(ticket.id, "needs_clarification", { clarification_comment_id: commentId });
        }
      } catch (err) { console.error(`Failed to post clarification comment for #${ticket.issue_number}:`, err); }
    } else {
      const summary = formatAssessmentSummary(assessment);
      updateTicketState(ticket.id, "assessed", { assessment_summary: summary, complexity: assessment.complexity });
      addNotification(ticket.id, "assessed", `Ticket #${ticket.issue_number} assessed and ready`);

      try {
        const commentBody = formatAssessmentComment(assessment);
        const commentId = postIssueComment(repo, issue.number, commentBody);
        if (commentId) {
          updateTicketState(ticket.id, "assessed", { assessment_comment_id: commentId });
        }
      } catch (err) { console.error(`Failed to post assessment comment for #${ticket.issue_number}:`, err); }
    }
  } catch (err) {
    updateTicketState(ticket.id, "blocked", { questions: `Assessment error: ${String(err)}` });
    addNotification(ticket.id, "blocked", `Assessment error for #${ticket.issue_number}`);
  }
}

async function assessTickets(
  items: { ticket: { id: number; issue_number: number }; issue: { number: number; title: string; body: string; comments: string[] }; repo: string }[],
) {
  const config = getConfig();
  const maxConcurrent = config.pipeline.max_concurrent_pipelines;

  // Process in batches of maxConcurrent
  for (let i = 0; i < items.length; i += maxConcurrent) {
    const batch = items.slice(i, i + maxConcurrent);
    await Promise.all(
      batch.map(({ ticket, issue, repo }) => assessSingleTicket(ticket, issue, repo))
    );
  }
}
