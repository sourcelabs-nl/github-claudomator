import { updateTicketState, addNotification } from "@/lib/db";
import { postIssueComment } from "@/lib/github";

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
    try {
      postIssueComment(repo, issueNumber, `Automation: Planning paused — needs clarification\n\n${questionsText}`);
    } catch (err) { console.error(`Failed to post doubts comment for #${issueNumber}:`, err); }
    return { state: "needs_clarification" };
  }

  const summary = plan.summary ?? "";
  const prUrl = plan.pr_url ?? "";
  updateTicketState(ticketId, "plan_ready", { plan_summary: summary, pr_url: prUrl });
  addNotification(ticketId, "plan_ready", `Plan ready for #${issueNumber}${prUrl ? ` — ${prUrl}` : ""}`);

  try {
    postIssueComment(repo, issueNumber, `Automation: Plan Ready\n\nA draft PR with the plan has been created: ${prUrl}\n\nReview the OpenSpec artifacts in the PR, then approve on the Automation Dashboard to start implementation.`);
  } catch (err) { console.error(`Failed to post plan-ready comment for #${issueNumber}:`, err); }

  return { state: "plan_ready", pr_url: prUrl };
}
