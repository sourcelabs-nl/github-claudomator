import { updateTicketState, addNotification } from "@/lib/db";
import { postOrUpdateComment, safePostComment } from "@/lib/github";

interface Assessment {
  summary?: string;
  steps?: string[];
  assumptions?: string[];
  complexity?: "simple" | "complex";
}

export interface ProcessAssessmentOpts {
  assessment: { status: string; reason?: string; evidence?: string[]; questions?: string[]; summary?: string; steps?: string[]; assumptions?: string[]; complexity?: "simple" | "complex" };
  ticketId: number;
  issueNumber: number;
  repo: string;
  existingAssessmentCommentId?: number | null;
  clarificationLabel?: string;
  postRejectionComment?: boolean;
}

/**
 * Process an assessment result: update ticket state, add notifications, and post/update GitHub comments.
 * Returns the resulting ticket state.
 */
export function processAssessmentResult(opts: ProcessAssessmentOpts): string {
  const {
    assessment,
    ticketId,
    issueNumber,
    repo,
    existingAssessmentCommentId = null,
    clarificationLabel = "Needs Clarification",
    postRejectionComment = true,
  } = opts;

  if (assessment.status === "rejected") {
    const reason = assessment.reason ?? "Bug report appears invalid";
    const evidence = (assessment.evidence ?? []).map((e: string) => `\`${e}\``).join(", ");
    const rejectionSummary = `**Rejected:** ${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
    updateTicketState(ticketId, "assessed", { assessment_summary: rejectionSummary });
    addNotification(ticketId, "assessed", `Ticket #${issueNumber} rejected: ${reason.slice(0, 100)}`);

    if (postRejectionComment) {
      const commentBody = `## Automation: Bug Report Rejected\n\n${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
      const commentId = postOrUpdateComment(repo, issueNumber, commentBody, existingAssessmentCommentId);
      if (commentId) {
        updateTicketState(ticketId, "assessed", { assessment_comment_id: commentId });
      }
    }

    return "assessed";
  }

  if (assessment.status === "needs_clarification") {
    const questionsText = assessment.questions!.join("\n");
    updateTicketState(ticketId, "needs_clarification", { questions: questionsText });
    addNotification(ticketId, "needs_clarification", `Ticket #${issueNumber} ${clarificationLabel === "Still Needs Clarification" ? "still needs" : "needs"} clarification`);

    const commentBody = `## Automation: ${clarificationLabel}\n\n${assessment.questions!.map((q: string) => `- [ ] ${q}`).join("\n")}`;
    const commentId = safePostComment(repo, issueNumber, commentBody);
    if (commentId) {
      updateTicketState(ticketId, "needs_clarification", { clarification_comment_id: commentId });
    }

    return "needs_clarification";
  }

  // Clear — mark as assessed
  const summary = formatAssessmentSummary(assessment);
  updateTicketState(ticketId, "assessed", { assessment_summary: summary, complexity: assessment.complexity });
  addNotification(ticketId, "assessed", `Ticket #${issueNumber} assessed and ready`);

  const commentBody = formatAssessmentComment(assessment);
  const commentId = postOrUpdateComment(repo, issueNumber, commentBody, existingAssessmentCommentId);
  if (commentId) {
    updateTicketState(ticketId, "assessed", { assessment_comment_id: commentId });
  }

  return "assessed";
}

const VALID_ASSESSMENT_STATUSES = ["clear", "needs_clarification", "rejected"];

/** Throw if assessment status is not one of the expected values. */
export function validateAssessmentStatus(assessment: { status: string }): void {
  if (!VALID_ASSESSMENT_STATUSES.includes(assessment.status)) {
    throw new Error(`Unexpected assessment status: ${JSON.stringify(assessment).slice(0, 200)}`);
  }
}

/** Build the script arguments for assess-ticket.sh. */
export function assessmentScriptArgs(issue: { number: number; title: string; body: string; comments: string[] }, feedback?: string): string[] {
  const args = [String(issue.number), issue.title, issue.body, JSON.stringify(issue.comments)];
  if (feedback?.trim()) {
    args.push(feedback.trim());
  }
  return args;
}

/** Format the shared body sections: complexity, summary, steps, assumptions. */
function formatAssessmentBody(assessment: Assessment): string[] {
  const sections: string[] = [];
  if (assessment.complexity) {
    sections.push(`**Complexity:** ${assessment.complexity}`);
  }
  sections.push(assessment.summary ?? "");
  if (assessment.steps?.length) {
    sections.push("### Steps\n\n" + assessment.steps.map((s) => `- ${s}`).join("\n"));
  }
  if (assessment.assumptions?.length) {
    sections.push("### Assumptions\n\n" + assessment.assumptions.map((a) => `- ${a}`).join("\n"));
  }
  return sections;
}

/** Format assessment for the dashboard assessment_summary field (markdown). */
export function formatAssessmentSummary(assessment: Assessment): string {
  return formatAssessmentBody(assessment).join("\n\n");
}

/** Format assessment as a GitHub markdown comment. */
export function formatAssessmentComment(assessment: Assessment): string {
  const sections = formatAssessmentBody(assessment);
  return ["## Automation: Assessment", ...sections].join("\n\n");
}
