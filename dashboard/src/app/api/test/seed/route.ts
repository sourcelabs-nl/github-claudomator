import { NextResponse } from "next/server";
import { upsertTicket, updateTicketState } from "@/lib/db";

export async function POST(req: Request) {
  if (process.env.TEST_MODE !== "true") {
    return NextResponse.json({ error: "Not available outside test mode" }, { status: 404 });
  }

  const body = await req.json();
  const {
    issue_number,
    repo,
    title,
    state,
    assessment_summary,
    plan_summary,
    pr_url,
    implementation_summary,
    complexity,
  } = body;

  // Create the ticket
  const ticket = upsertTicket(issue_number, repo, title, "queued");

  // Update to desired state with extra fields
  if (state !== "queued") {
    updateTicketState(ticket.id, state, {
      assessment_summary,
      plan_summary,
      pr_url,
      implementation_summary,
      complexity,
    });
  }

  return NextResponse.json({ id: ticket.id, state });
}
