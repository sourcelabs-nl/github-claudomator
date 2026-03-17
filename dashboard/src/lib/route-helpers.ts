import { NextRequest, NextResponse } from "next/server";
import { getTicketById, type Ticket } from "@/lib/db";
import { fetchIssue, type GitHubIssue } from "@/lib/github";

type TicketResult =
  | { ticket: Ticket; body: Record<string, unknown>; error?: never }
  | { ticket?: never; body?: never; error: NextResponse };

/** Parse request JSON, validate `id`, and look up the ticket. */
export async function parseTicketRequest(req: NextRequest): Promise<TicketResult> {
  const body = await req.json();
  if (!body.id) {
    return { error: NextResponse.json({ error: "id is required" }, { status: 400 }) };
  }
  const ticket = getTicketById(body.id);
  if (!ticket) {
    return { error: NextResponse.json({ error: "Ticket not found" }, { status: 404 }) };
  }
  return { ticket, body };
}

type IssueResult =
  | { issue: GitHubIssue; error?: never }
  | { issue?: never; error: NextResponse };

/** Fetch a GitHub issue, returning an error response on failure. */
export function fetchIssueOrError(repo: string, issueNumber: number): IssueResult {
  try {
    return { issue: fetchIssue(repo, issueNumber) };
  } catch (err) {
    return { error: NextResponse.json({ error: "Failed to fetch issue", detail: String(err) }, { status: 500 }) };
  }
}
