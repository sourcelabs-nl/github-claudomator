import { updateTicketState, addNotification } from "@/lib/db";
import { postIssueComment, updateIssueComment } from "@/lib/github";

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
      try {
        const commentBody = `## Automation: Bug Report Rejected\n\n${reason}${evidence ? `\n\n**Evidence:** ${evidence}` : ""}`;
        if (existingAssessmentCommentId) {
          updateIssueComment(repo, existingAssessmentCommentId, commentBody);
        } else {
          const commentId = postIssueComment(repo, issueNumber, commentBody);
          if (commentId) {
            updateTicketState(ticketId, "assessed", { assessment_comment_id: commentId });
          }
        }
      } catch (err) { console.error(`Failed to post rejection comment for #${issueNumber}:`, err); }
    }

    return "assessed";
  }

  if (assessment.status === "needs_clarification") {
    const questionsText = assessment.questions!.join("\n");
    updateTicketState(ticketId, "needs_clarification", { questions: questionsText });
    addNotification(ticketId, "needs_clarification", `Ticket #${issueNumber} ${clarificationLabel === "Still Needs Clarification" ? "still needs" : "needs"} clarification`);

    try {
      const commentBody = `## Automation: ${clarificationLabel}\n\n${assessment.questions!.map((q: string) => `- [ ] ${q}`).join("\n")}`;
      const commentId = postIssueComment(repo, issueNumber, commentBody);
      if (commentId) {
        updateTicketState(ticketId, "needs_clarification", { clarification_comment_id: commentId });
      }
    } catch (err) { console.error(`Failed to post clarification comment for #${issueNumber}:`, err); }

    return "needs_clarification";
  }

  // Clear — mark as assessed
  const summary = formatAssessmentSummary(assessment);
  updateTicketState(ticketId, "assessed", { assessment_summary: summary, complexity: assessment.complexity });
  addNotification(ticketId, "assessed", `Ticket #${issueNumber} assessed and ready`);

  try {
    const commentBody = formatAssessmentComment(assessment);
    if (existingAssessmentCommentId) {
      updateIssueComment(repo, existingAssessmentCommentId, commentBody);
    } else {
      const commentId = postIssueComment(repo, issueNumber, commentBody);
      if (commentId) {
        updateTicketState(ticketId, "assessed", { assessment_comment_id: commentId });
      }
    }
  } catch (err) { console.error(`Failed to post/update assessment comment for #${issueNumber}:`, err); }

  return "assessed";
}

/** Format assessment for the dashboard assessment_summary field (markdown). */
export function formatAssessmentSummary(assessment: Assessment): string {
  const parts: string[] = [];
  if (assessment.complexity) {
    parts.push(`**Complexity:** ${assessment.complexity}`);
  }
  parts.push(assessment.summary ?? "");
  if (assessment.steps?.length) {
    parts.push("### Steps\n\n" + assessment.steps.map((s) => `- ${s}`).join("\n"));
  }
  if (assessment.assumptions?.length) {
    parts.push("### Assumptions\n\n" + assessment.assumptions.map((a) => `- ${a}`).join("\n"));
  }
  return parts.join("\n\n");
}

/** Format assessment as a GitHub markdown comment. */
export function formatAssessmentComment(assessment: Assessment): string {
  const header = assessment.complexity
    ? `## Automation: Assessment\n\n**Complexity:** ${assessment.complexity}\n\n${assessment.summary ?? ""}`
    : `## Automation: Assessment\n\n${assessment.summary ?? ""}`;
  const sections: string[] = [header];
  if (assessment.steps?.length) {
    sections.push("### Steps\n\n" + assessment.steps.map((s) => `- ${s}`).join("\n"));
  }
  if (assessment.assumptions?.length) {
    sections.push("### Assumptions\n\n" + assessment.assumptions.map((a) => `- ${a}`).join("\n"));
  }
  return sections.join("\n\n");
}
