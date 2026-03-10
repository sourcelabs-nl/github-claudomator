import { execSync } from "child_process";

export interface GitHubIssue {
  number: number;
  title: string;
  body: string;
  comments: string[];
  projectItemId?: string;
}

export function fetchReadyTickets(
  repo: string,
  projectNumber: number,
  readyColumn: string
): GitHubIssue[] {
  const [owner] = repo.split("/");

  // Use organization-level project query (works for org-owned projects)
  const query = `
    query($owner: String!, $projectNumber: Int!) {
      organization(login: $owner) {
        projectV2(number: $projectNumber) {
          id
          items(first: 100) {
            nodes {
              id
              fieldValueByName(name: "Status") {
                ... on ProjectV2ItemFieldSingleSelectValue {
                  name
                }
              }
              content {
                ... on Issue {
                  number
                  title
                  body
                  comments(first: 50) {
                    nodes {
                      body
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  `;

  const result = execSync(
    `gh api graphql -f query='${query.replace(/'/g, "'\\''")}' -F owner='${owner}' -F projectNumber=${projectNumber}`,
    { encoding: "utf-8", timeout: 30000 }
  );

  const data = JSON.parse(result);
  const items = data.data?.organization?.projectV2?.items?.nodes ?? [];

  const issues: GitHubIssue[] = [];
  for (const item of items) {
    const status = item.fieldValueByName?.name;
    const content = item.content;
    if (status === readyColumn && content?.number) {
      issues.push({
        number: content.number,
        title: content.title,
        body: content.body ?? "",
        comments: (content.comments?.nodes ?? []).map(
          (c: { body: string }) => c.body
        ),
        projectItemId: item.id,
      });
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
  const [owner] = repo.split("/");

  const query = `
    query($owner: String!, $projectNumber: Int!) {
      organization(login: $owner) {
        projectV2(number: $projectNumber) {
          items(first: 100) {
            nodes {
              id
              content {
                ... on Issue {
                  number
                }
              }
            }
          }
        }
      }
    }
  `;

  const result = execSync(
    `gh api graphql -f query='${query.replace(/'/g, "'\\''")}' -F owner='${owner}' -F projectNumber=${projectNumber}`,
    { encoding: "utf-8", timeout: 15000 }
  );

  const data = JSON.parse(result);
  const items = data.data?.organization?.projectV2?.items?.nodes ?? [];
  const item = items.find((i: { id: string; content?: { number?: number } }) => i.content?.number === issueNumber);
  return item?.id ?? null;
}

export function moveProjectItem(
  repo: string,
  projectNumber: number,
  itemId: string,
  targetStatus: string
): void {
  const [owner] = repo.split("/");

  // First, get the project ID and Status field with its options
  const fieldQuery = `
    query($owner: String!, $projectNumber: Int!) {
      organization(login: $owner) {
        projectV2(number: $projectNumber) {
          id
          field(name: "Status") {
            ... on ProjectV2SingleSelectField {
              id
              options {
                id
                name
              }
            }
          }
        }
      }
    }
  `;

  const fieldResult = execSync(
    `gh api graphql -f query='${fieldQuery.replace(/'/g, "'\\''")}' -F owner='${owner}' -F projectNumber=${projectNumber}`,
    { encoding: "utf-8", timeout: 15000 }
  );

  const fieldData = JSON.parse(fieldResult);
  const project = fieldData.data?.organization?.projectV2;
  const projectId = project?.id;
  const statusField = project?.field;
  const statusFieldId = statusField?.id;
  const targetOption = statusField?.options?.find(
    (o: { id: string; name: string }) => o.name === targetStatus
  );

  if (!projectId || !statusFieldId || !targetOption) {
    throw new Error(`Could not find project/field/option for status "${targetStatus}"`);
  }

  // Update the item's status
  const mutation = `
    mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $projectId
        itemId: $itemId
        fieldId: $fieldId
        value: { singleSelectOptionId: $optionId }
      }) {
        projectV2Item { id }
      }
    }
  `;

  execSync(
    `gh api graphql -f query='${mutation.replace(/'/g, "'\\''")}' -F projectId='${projectId}' -F itemId='${itemId}' -F fieldId='${statusFieldId}' -F optionId='${targetOption.id}'`,
    { encoding: "utf-8", timeout: 15000 }
  );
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
  } catch {
    // Fallback: post without capturing ID
    execSync(
      `gh issue comment ${issueNumber} --repo ${repo} --body-file -`,
      { encoding: "utf-8", timeout: 15000, input: body }
    );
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
  } catch {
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
