import { NextResponse } from "next/server";
import { getAllTickets } from "@/lib/db";
import { recoverStuckTickets } from "@/lib/recovery";

export async function GET() {
  recoverStuckTickets();
  const tickets = getAllTickets();
  return NextResponse.json(tickets);
}
