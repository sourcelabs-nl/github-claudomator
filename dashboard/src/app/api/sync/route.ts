import { NextRequest, NextResponse } from "next/server";
import { updateTicketInfo } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { parseTicketRequest, fetchIssueOrError } from "@/lib/route-helpers";

export async function POST(req: NextRequest) {
  const parsed = await parseTicketRequest(req);
  if (parsed.error) return parsed.error;
  const { ticket } = parsed;

  const target = getTargetForRepo(ticket.repo);

  const fetched = fetchIssueOrError(target.repo, ticket.issue_number);
  if (fetched.error) return fetched.error;
  const { issue } = fetched;

  updateTicketInfo(ticket.id, issue.title, issue.body || undefined);

  return NextResponse.json({ title: issue.title });
}
