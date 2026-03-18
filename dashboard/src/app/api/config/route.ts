import { NextResponse } from "next/server";
import { getConfig, checkIsolationHealth } from "@/lib/config";
import { checkGitHubHealth } from "@/lib/github";

export async function GET() {
  const config = getConfig();
  const targets = config.targets.map((t) => ({
    repo: t.repo,
    projectName: t.project_name ?? t.repo.split("/").pop() ?? t.repo,
    projectNumber: t.project_number,
  }));
  const github = checkGitHubHealth(config.targets.map((t) => t.repo));
  const isolation = checkIsolationHealth();
  return NextResponse.json({ targets, github, isolation, instanceId: config.instance_id, maxConcurrentPipelines: config.pipeline.max_concurrent_pipelines });
}
