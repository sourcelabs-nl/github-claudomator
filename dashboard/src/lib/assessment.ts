interface Assessment {
  summary?: string;
  steps?: string[];
  assumptions?: string[];
}

/** Format assessment for the dashboard plan_summary field (plain text with bullet points). */
export function formatAssessmentSummary(assessment: Assessment): string {
  const parts: string[] = [assessment.summary ?? ""];
  if (assessment.steps?.length) {
    parts.push("\nSteps:\n" + assessment.steps.map((s) => `• ${s}`).join("\n"));
  }
  if (assessment.assumptions?.length) {
    parts.push("\nAssumptions:\n" + assessment.assumptions.map((a) => `• ${a}`).join("\n"));
  }
  return parts.join("\n");
}

/** Format assessment as a GitHub markdown comment. */
export function formatAssessmentComment(assessment: Assessment): string {
  const sections: string[] = [`## Automation: Assessment\n\n${assessment.summary ?? ""}`];
  if (assessment.steps?.length) {
    sections.push("### Steps\n\n" + assessment.steps.map((s) => `- ${s}`).join("\n"));
  }
  if (assessment.assumptions?.length) {
    sections.push("### Assumptions\n\n" + assessment.assumptions.map((a) => `- ${a}`).join("\n"));
  }
  return sections.join("\n\n");
}
