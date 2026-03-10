import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";

export async function GET() {
  const config = getConfig();
  const projectName = config.target.repo.split("/").pop() ?? config.target.repo;
  return NextResponse.json({ projectName, repo: config.target.repo });
}
