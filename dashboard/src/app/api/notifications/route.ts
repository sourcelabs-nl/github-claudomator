import { NextResponse } from "next/server";
import { getRecentNotifications } from "@/lib/db";

export async function GET() {
  const notifications = getRecentNotifications(50);
  return NextResponse.json(notifications);
}
