import { NextResponse } from "next/server";
import { getAllTickets } from "@/lib/db";
import { recoverStuckTickets, cleanupOrphanedContainers } from "@/lib/recovery";

let orphanCleanupDone = false;

export async function GET() {
  if (!orphanCleanupDone) {
    orphanCleanupDone = true;
    // Run asynchronously — don't block the first ticket response
    setTimeout(() => {
      try { cleanupOrphanedContainers(); } catch (err) { console.error("Orphan container cleanup failed:", err); }
    }, 0);
  }
  recoverStuckTickets();
  const tickets = getAllTickets();
  return NextResponse.json(tickets);
}
