import { NextResponse } from "next/server";
import { getAllTickets } from "@/lib/db";
import { recoverStuckTickets, cleanupOrphanedContainers } from "@/lib/recovery";

let orphanCleanupDone = false;

export async function GET() {
  if (!orphanCleanupDone) {
    orphanCleanupDone = true;
    cleanupOrphanedContainers();
  }
  recoverStuckTickets();
  const tickets = getAllTickets();
  return NextResponse.json(tickets);
}
