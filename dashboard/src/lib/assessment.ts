interface Assessment {
  summary?: string;
  steps?: string[];
  assumptions?: string[];
  complexity?: "simple" | "complex";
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
