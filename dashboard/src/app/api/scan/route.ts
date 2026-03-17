import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { fetchReadyTickets } from "@/lib/github";
import { upsertTicket, updateTicketState, updateTicketInfo, addNotification, getTicketsByRepoAndStates, getTicketByIssueNumberAndRepo } from "@/lib/db";
import type { TicketState } from "@/lib/db";
import fs from "fs";
import path from "path";

export async function POST() {
  const config = getConfig();
  const allResults = [];
  const allArchived: number[] = [];

  for (const target of config.targets) {
    const { repo, project_number, columns } = target;

    // Detect OpenSpec availability: check if openspec/ directory exists in the cloned repo
    const repoName = repo.split("/").pop() ?? repo;
    const projectRoot = path.join(process.cwd(), "..");
    const workDir = path.join(projectRoot, "work", repoName);
    const openspecAvailable = fs.existsSync(path.join(workDir, "openspec")) ? "true" : "false";

    let issues: ReturnType<typeof fetchReadyTickets>;
    try {
      issues = fetchReadyTickets(repo, project_number, columns.ready);
    } catch (err) {
      console.error(`Failed to fetch tickets for ${repo}:`, err);
      allResults.push({ repo, error: String(err) });
      continue;
    }

    // Mark ready tickets that left the Ready column as unavailable; archive other pre-work tickets
    const readyIssueNumbers = new Set(issues.map((i) => i.number));
    const preWorkStates: TicketState[] = ["ready", "assessing", "assessed", "needs_clarification"];
    const preWorkTickets = getTicketsByRepoAndStates(repo, preWorkStates);

    for (const ticket of preWorkTickets) {
      if (!readyIssueNumbers.has(ticket.issue_number)) {
        if (ticket.state === "ready") {
          updateTicketState(ticket.id, "unavailable");
          addNotification(ticket.id, "unavailable", `Ticket #${ticket.issue_number} is no longer in the Ready column`);
        } else {
          updateTicketState(ticket.id, "archived");
          addNotification(ticket.id, "archived", `Auto-archived ticket #${ticket.issue_number} (no longer in Ready column)`);
        }
        allArchived.push(ticket.issue_number);
      }
    }

    for (const issue of issues) {
      const existing = getTicketByIssueNumberAndRepo(issue.number, repo);

      if (existing) {
        updateTicketInfo(existing.id, issue.title, issue.body, openspecAvailable);
        allResults.push({ repo, issue: issue.number, updated: true });
        continue;
      }

      const ticket = upsertTicket(issue.number, repo, issue.title, "ready", issue.body, openspecAvailable);
      addNotification(ticket.id, "ready", `Imported ticket #${issue.number}: ${issue.title}`);
      allResults.push({ repo, issue: issue.number, state: "ready" });
    }
  }

  return NextResponse.json({ tickets: allResults, archived: allArchived });
}
