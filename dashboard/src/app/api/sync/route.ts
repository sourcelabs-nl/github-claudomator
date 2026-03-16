import { NextRequest, NextResponse } from "next/server";
import { getTicketById, updateTicketInfo } from "@/lib/db";
import { getTargetForRepo } from "@/lib/config";
import { fetchIssue } from "@/lib/github";

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const ticket = getTicketById(id);
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const target = getTargetForRepo(ticket.repo);

  let issue;
  try {
    issue = fetchIssue(target.repo, ticket.issue_number);
  } catch (err) {
    console.error(`Failed to fetch issue #${ticket.issue_number} from GitHub:`, err);
    return NextResponse.json({ error: "Failed to fetch issue from GitHub", detail: String(err) }, { status: 500 });
  }

  updateTicketInfo(ticket.id, issue.title, issue.body || undefined);

  return NextResponse.json({ title: issue.title });
}
