import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { checkGitHubHealth } from "@/lib/github";

export async function GET() {
  const config = getConfig();
  const targets = config.targets.map((t) => ({
    repo: t.repo,
    projectName: t.project_name ?? t.repo.split("/").pop() ?? t.repo,
    projectNumber: t.project_number,
  }));
  const github = checkGitHubHealth(config.targets.map((t) => t.repo));
  return NextResponse.json({ targets, github, instanceId: config.instance_id, maxConcurrentPipelines: config.pipeline.max_concurrent_pipelines });
}
