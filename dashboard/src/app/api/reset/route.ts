import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST() {
  const db = getDb();
  db.exec("DELETE FROM ticket_logs");
  db.exec("DELETE FROM notifications");
  db.exec("DELETE FROM tickets");
  return NextResponse.json({ ok: true });
}
