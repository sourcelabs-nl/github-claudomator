import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";

export async function GET() {
  const config = getConfig();
  const targets = config.targets.map((t) => ({
    repo: t.repo,
    projectName: t.project_name ?? t.repo.split("/").pop() ?? t.repo,
    projectNumber: t.project_number,
  }));
  return NextResponse.json({ targets });
}
