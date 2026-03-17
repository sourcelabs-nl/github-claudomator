import { updateTicketState, addNotification } from "@/lib/db";
import { postIssueComment } from "@/lib/github";
import { parseLastJson } from "@/lib/parse-json";

export interface ProcessImplementationOpts {
  result: { stdout: string; stderr: string };
  ticketId: number;
  issueNumber: number;
  repo?: string;
}

/**
 * Process an implementation script result: parse output, update ticket state, add notifications,
 * and optionally post a GitHub comment on success.
 */
export function processImplementationResult(opts: ProcessImplementationOpts): void {
  const { result, ticketId, issueNumber, repo } = opts;

  let impl;
  try {
    impl = parseLastJson(result.stdout);
  } catch {
    updateTicketState(ticketId, "blocked", { questions: `Implementation failed: ${result.stderr || result.stdout.slice(0, 2000)}` });
    addNotification(ticketId, "blocked", `Implementation failed for #${issueNumber}`);
    return;
  }

  if (impl.status === "success" && impl.pr_url) {
    updateTicketState(ticketId, "implemented", { pr_url: impl.pr_url, implementation_summary: impl.summary ?? "" });
    addNotification(ticketId, "implemented", `PR created for #${issueNumber}: ${impl.pr_url}`);
    if (repo) {
      try {
        postIssueComment(repo, issueNumber, `Automation: Implementation complete. PR is ready for review: ${impl.pr_url}`);
      } catch (err) { console.error(`Failed to post implementation comment for #${issueNumber}:`, err); }
    }
  } else {
    updateTicketState(ticketId, "blocked", { questions: impl.error ?? "Unknown error" });
    addNotification(ticketId, "blocked", `Implementation blocked for #${issueNumber}`);
  }
}
