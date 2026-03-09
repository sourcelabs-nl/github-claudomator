import { NextResponse } from "next/server";
import { getRecentNotifications, clearNotifications } from "@/lib/db";

export async function GET() {
  const notifications = getRecentNotifications(50);
  return NextResponse.json(notifications);
}

export async function DELETE() {
  clearNotifications();
  return NextResponse.json({ ok: true });
}
