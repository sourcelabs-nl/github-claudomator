import { NextRequest, NextResponse } from "next/server";
import { getTicketLogs } from "@/lib/db";

export async function GET(req: NextRequest) {
  const ticketId = Number(req.nextUrl.searchParams.get("ticket_id"));
  const afterId = Number(req.nextUrl.searchParams.get("after") ?? "0");

  if (!ticketId) {
    return NextResponse.json({ error: "ticket_id is required" }, { status: 400 });
  }

  const logs = getTicketLogs(ticketId, afterId);
  return NextResponse.json(logs);
}
