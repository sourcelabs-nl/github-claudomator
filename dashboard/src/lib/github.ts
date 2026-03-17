import { execSync } from "child_process";
import { addNotification } from "@/lib/db";

export interface GitHubIssue {
  number: number;
  title: string;
  body: string;
  comments: string[];
  projectItemId?: string;
}

interface ProjectItem {
  id: string;
  status: string;
  content?: { number?: number };
}

/** Fetch all project items for a given project. */
function fetchProjectItems(repo: string, projectNumber: number): ProjectItem[] {
  const [owner] = repo.split("/");
  const result = execSync(
    `gh project item-list ${projectNumber} --owner ${owner} --format json --limit 100`,
    { encoding: "utf-8", timeout: 30000 }
  );
  return JSON.parse(result).items ?? [];
}

export function fetchReadyTickets(
  repo: string,
  projectNumber: number,
  readyColumn: string
): GitHubIssue[] {
  const items = fetchProjectItems(repo, projectNumber).filter(
    (item) => item.status === readyColumn
  );

  const issues: GitHubIssue[] = [];
  for (const item of items) {
    const issueNumber = item.content?.number;
    if (!issueNumber) continue;
    try {
      const issue = fetchIssue(repo, issueNumber);
      issue.projectItemId = item.id;
      issues.push(issue);
    } catch (err) {
      console.error(`Failed to fetch issue #${issueNumber}:`, err);
    }
  }

  return issues;
}

export function fetchIssue(
  repo: string,
  issueNumber: number
): GitHubIssue {
  const result = execSync(
    `gh api repos/${repo}/issues/${issueNumber}`,
    { encoding: "utf-8", timeout: 15000 }
  );
  const issue = JSON.parse(result);

  // Fetch comments separately
  const commentsResult = execSync(
    `gh api repos/${repo}/issues/${issueNumber}/comments --paginate`,
    { encoding: "utf-8", timeout: 15000 }
  );
  const commentsData = JSON.parse(commentsResult);
  const comments = (commentsData ?? []).map((c: { body: string }) => c.body);

  return {
    number: issue.number,
    title: issue.title,
    body: issue.body ?? "",
    comments,
  };
}

export function findProjectItemId(
  repo: string,
  projectNumber: number,
  issueNumber: number
): string | null {
  const items = fetchProjectItems(repo, projectNumber);
  const item = items.find((i) => i.content?.number === issueNumber);
  return item?.id ?? null;
}

export function moveProjectItem(
  repo: string,
  projectNumber: number,
  itemId: string,
  targetStatus: string
): void {
  const [owner] = repo.split("/");

  // Get the project's internal ID
  const projectResult = execSync(
    `gh project view ${projectNumber} --owner ${owner} --format json`,
    { encoding: "utf-8", timeout: 15000 }
  );
  const projectId = JSON.parse(projectResult).id;
  if (!projectId) {
    throw new Error(`Could not find project ID for project ${projectNumber}`);
  }

  // Get the Status field ID and option IDs
  const fieldsResult = execSync(
    `gh project field-list ${projectNumber} --owner ${owner} --format json`,
    { encoding: "utf-8", timeout: 15000 }
  );
  const fields = JSON.parse(fieldsResult).fields ?? [];
  const statusField = fields.find((f: { name: string }) => f.name === "Status");
  if (!statusField) {
    throw new Error(`Could not find Status field on project ${projectNumber}`);
  }
  const targetOption = statusField.options?.find(
    (o: { name: string }) => o.name === targetStatus
  );
  if (!targetOption) {
    throw new Error(`Could not find option "${targetStatus}" in Status field`);
  }

  // Set the status
  execSync(
    `gh project item-edit --project-id ${projectId} --id ${itemId} --field-id ${statusField.id} --single-select-option-id ${targetOption.id}`,
    { encoding: "utf-8", timeout: 15000 }
  );
}

export function moveToInProgress(
  repo: string,
  projectNumber: number,
  issueNumber: number,
  inProgressColumn: string,
  ticketId: number,
  currentState: string
): void {
  try {
    const itemId = findProjectItemId(repo, projectNumber, issueNumber);
    if (itemId) {
      moveProjectItem(repo, projectNumber, itemId, inProgressColumn);
      console.log(`Moved issue #${issueNumber} to "${inProgressColumn}"`);
    } else {
      console.error(`No project item found for issue #${issueNumber}`);
      addNotification(ticketId, currentState, `Warning: no project item found for #${issueNumber}, could not move on project board`);
    }
  } catch (err) {
    console.error(`Failed to move project item to "${inProgressColumn}":`, err);
    addNotification(ticketId, currentState, `Warning: failed to move #${issueNumber} to "${inProgressColumn}" on project board`);
  }
}

export function postIssueComment(
  repo: string,
  issueNumber: number,
  body: string
): number | null {
  try {
    const result = execSync(
      `gh api repos/${repo}/issues/${issueNumber}/comments --input -`,
      { encoding: "utf-8", timeout: 15000, input: JSON.stringify({ body }) }
    );
    const parsed = JSON.parse(result);
    return parsed.id ?? null;
  } catch (err) {
    console.error("REST comment post failed, falling back to CLI:", err);
    try {
      execSync(
        `gh issue comment ${issueNumber} --repo ${repo} --body-file -`,
        { encoding: "utf-8", timeout: 15000, input: body }
      );
    } catch (fallbackErr) {
      console.error("CLI comment fallback also failed:", fallbackErr);
    }
    return null;
  }
}

export function getIssueCommentBody(
  repo: string,
  commentId: number
): string | null {
  try {
    const result = execSync(
      `gh api repos/${repo}/issues/comments/${commentId}`,
      { encoding: "utf-8", timeout: 15000 }
    );
    return JSON.parse(result).body ?? null;
  } catch (err) {
    console.error("Failed to fetch comment body:", err);
    return null;
  }
}

export function updateIssueComment(
  repo: string,
  commentId: number,
  body: string
): void {
  execSync(
    `gh api repos/${repo}/issues/comments/${commentId} -X PATCH --input -`,
    { encoding: "utf-8", timeout: 15000, input: JSON.stringify({ body }) }
  );
}

/** Post a comment, logging errors instead of throwing. Returns the comment ID or null. */
export function safePostComment(repo: string, issueNumber: number, body: string): number | null {
  try {
    return postIssueComment(repo, issueNumber, body);
  } catch (err) {
    console.error(`Failed to post comment for #${issueNumber}:`, err);
    return null;
  }
}

/** Update a comment, logging errors instead of throwing. */
export function safeUpdateComment(repo: string, commentId: number, body: string): void {
  try {
    updateIssueComment(repo, commentId, body);
  } catch (err) {
    console.error(`Failed to update comment ${commentId}:`, err);
  }
}

/** Post or update a GitHub comment. Returns the new comment ID if a new comment was created. */
export function postOrUpdateComment(
  repo: string,
  issueNumber: number,
  body: string,
  existingCommentId: number | null,
): number | null {
  if (existingCommentId) {
    safeUpdateComment(repo, existingCommentId, body);
    return null;
  }
  return safePostComment(repo, issueNumber, body);
}

/** Get the authenticated GitHub user's login name. */
export function getAuthenticatedUser(): string {
  try {
    const result = execSync("gh api user --jq .login", { encoding: "utf-8", timeout: 10000 }).trim();
    return result || "unknown";
  } catch (err) {
    console.error("Failed to fetch authenticated GitHub user:", err);
    return "unknown";
  }
}

/** Post a claim comment for the distributed claim protocol. Returns the comment ID. */
export function postClaimComment(repo: string, issueNumber: number, instanceId: string): number | null {
  const timestamp = Math.floor(Date.now() / 1000);
  const ghUser = getAuthenticatedUser();
  const body = `<!-- claudomator-claim:${instanceId}:${timestamp} -->\n## Automation: Claimed\nClaimed by **@${ghUser}** (instance: ${instanceId}) — assessing...`;
  return postIssueComment(repo, issueNumber, body);
}

/** Fetch all claim comments on an issue (identified by the HTML marker). */
export function fetchClaimComments(repo: string, issueNumber: number): { id: number; instanceId: string; timestamp: number }[] {
  try {
    const result = execSync(
      `gh api repos/${repo}/issues/${issueNumber}/comments --paginate`,
      { encoding: "utf-8", timeout: 15000 }
    );
    const comments: { id: number; body: string }[] = JSON.parse(result) ?? [];
    const claimPattern = /<!-- claudomator-claim:([^:]+):(\d+) -->/;
    return comments
      .map((c) => {
        const match = c.body.match(claimPattern);
        if (!match) return null;
        return { id: c.id, instanceId: match[1], timestamp: Number(match[2]) };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);
  } catch (err) {
    console.error(`Failed to fetch claim comments for #${issueNumber}:`, err);
    return [];
  }
}

/** Delete a comment by ID. */
export function deleteComment(repo: string, commentId: number): void {
  try {
    execSync(
      `gh api repos/${repo}/issues/comments/${commentId} -X DELETE`,
      { encoding: "utf-8", timeout: 15000 }
    );
  } catch (err) {
    console.error(`Failed to delete comment ${commentId}:`, err);
  }
}

/** Assign an issue to a user (best-effort). */
export function assignIssue(repo: string, issueNumber: number, assignee: string): void {
  try {
    execSync(
      `gh api repos/${repo}/issues/${issueNumber}/assignees --input -`,
      { encoding: "utf-8", timeout: 15000, input: JSON.stringify({ assignees: [assignee] }) }
    );
  } catch (err) {
    console.error(`Failed to assign #${issueNumber} to ${assignee}:`, err);
  }
}

/** Build a feedback comment body. */
export function feedbackCommentBody(feedback: string): string {
  return `## Automation: User Feedback\n\n${feedback.trim()}`;
}

export interface GitHubHealthResult {
  authenticated: boolean;
  user: string | null;
  repos: Record<string, { accessible: boolean; error?: string }>;
}

export function checkGitHubHealth(repos: string[]): GitHubHealthResult {
  let authenticated = false;
  let user: string | null = null;

  try {
    const authOutput = execSync("gh auth status 2>&1", {
      encoding: "utf-8",
      timeout: 10000,
      shell: "/bin/bash",
    });
    authenticated = authOutput.includes("Logged in to");
    const userMatch = authOutput.match(/Logged in to [^ ]+ account (\S+)/);
    if (userMatch) {
      user = userMatch[1];
    }
  } catch (err) {
    console.error("GitHub auth check failed:", err);
  }

  const repoStatuses: Record<string, { accessible: boolean; error?: string }> = {};
  for (const repo of repos) {
    try {
      execSync(`gh api repos/${repo}`, {
        encoding: "utf-8",
        timeout: 10000,
      });
      repoStatuses[repo] = { accessible: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`GitHub repo access check failed for ${repo}:`, err);
      repoStatuses[repo] = { accessible: false, error: message };
    }
  }

  return { authenticated, user, repos: repoStatuses };
}
