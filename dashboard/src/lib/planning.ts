import { updateTicketState, addNotification } from "@/lib/db";
import { safePostComment } from "@/lib/github";

export interface ProcessPlanOpts {
  plan: { status: string; error?: string; doubts?: string[]; questions?: string[]; summary?: string; pr_url?: string };
  planResult: { stderr: string; stdout: string; exitCode: number };
  ticketId: number;
  issueNumber: number;
  repo: string;
}

export interface ProcessPlanReturn {
  state: string;
  pr_url?: string;
  error?: string;
  errorDetail?: string;
}

/** Format a script result into a human-readable error detail string. */
export function formatScriptErrorDetail(result: { stderr: string; stdout: string; exitCode: number }): string {
  return [
    result.stderr && `stderr: ${result.stderr}`,
    result.stdout && `stdout: ${result.stdout.slice(0, 2000)}`,
    `exit code: ${result.exitCode}`,
  ].filter(Boolean).join("\n\n");
}

/**
 * Process a plan result: update ticket state, add notifications, and post GitHub comments.
 * Returns the resulting state and optional PR URL or error detail.
 */
export function processPlanResult(opts: ProcessPlanOpts): ProcessPlanReturn {
  const { plan, planResult, ticketId, issueNumber, repo } = opts;

  if (plan.status === "error") {
    updateTicketState(ticketId, "blocked", { questions: `Planning error: ${plan.error}` });
    addNotification(ticketId, "blocked", `Planning failed for #${issueNumber}`);
    return { state: "blocked", error: plan.error };
  }

  if (plan.status === "has_doubts" || plan.status === "needs_clarification") {
    const questionsText = (plan.doubts ?? plan.questions ?? []).join("\n");
    updateTicketState(ticketId, "needs_clarification", { questions: questionsText });
    addNotification(ticketId, "needs_clarification", `Planning raised doubts for #${issueNumber}`);
    safePostComment(repo, issueNumber, `Automation: Planning paused — needs clarification\n\n${questionsText}`);
    return { state: "needs_clarification" };
  }

  const summary = plan.summary ?? "";
  const prUrl = plan.pr_url ?? "";
  updateTicketState(ticketId, "plan_ready", { plan_summary: summary, pr_url: prUrl });
  addNotification(ticketId, "plan_ready", `Plan ready for #${issueNumber}${prUrl ? ` — ${prUrl}` : ""}`);

  safePostComment(repo, issueNumber, `Automation: Plan Ready\n\nA draft PR with the plan has been created: ${prUrl}\n\nReview the OpenSpec artifacts in the PR, then approve on the Automation Dashboard to start implementation.`);

  return { state: "plan_ready", pr_url: prUrl };
}
