import fs from "fs";
import path from "path";
import YAML from "yaml";

export interface Target {
  repo: string;
  project_name?: string;
  project_number: number;
  columns: {
    ready: string;
    in_progress: string;
  };
}

export interface AppConfig {
  instance_id: string;
  targets: Target[];
  pipeline: {
    max_concurrent_pipelines: number;
    max_impl_attempts: number;
    max_verify_attempts: number;
  };
  dashboard: {
    port: number;
  };
}

let _config: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!_config) {
    const configPath = path.join(process.cwd(), "..", "config.yaml");
    if (!fs.existsSync(configPath)) {
      throw new Error(`Config file not found: ${configPath}`);
    }
    const raw = fs.readFileSync(configPath, "utf-8");
    const parsed = YAML.parse(raw);

    // Support both "targets" (array) and legacy "target" (single object)
    const instanceId = parsed?.instance_id;
    if (!instanceId || typeof instanceId !== "string") {
      throw new Error("config.yaml: instance_id is required (e.g. instance_id: \"team-a\")");
    }

    const rawTargets: unknown[] = parsed?.targets ?? (parsed?.target ? [parsed.target] : []);
    if (rawTargets.length === 0) throw new Error("config.yaml: no targets defined");

    const targets: Target[] = rawTargets.map((rawTarget: unknown, i: number) => {
      const t = rawTarget as Record<string, unknown>;
      if (!t?.repo) throw new Error(`config.yaml: targets[${i}] missing repo`);
      if (!t?.project_number) throw new Error(`config.yaml: targets[${i}] missing project_number`);
      const cols = t?.columns as Record<string, string> | undefined;
      if (!cols?.ready) throw new Error(`config.yaml: targets[${i}] missing columns.ready`);
      if (!cols?.in_progress) throw new Error(`config.yaml: targets[${i}] missing columns.in_progress`);
      return {
        repo: String(t.repo),
        project_name: t.project_name ? String(t.project_name) : undefined,
        project_number: Number(t.project_number),
        columns: {
          ready: String(cols.ready),
          in_progress: String(cols.in_progress),
        },
      };
    });

    _config = {
      instance_id: String(instanceId),
      targets,
      pipeline: {
        max_concurrent_pipelines: Number(parsed.pipeline?.max_concurrent_pipelines ?? 3),
        max_impl_attempts: Number(parsed.pipeline?.max_impl_attempts ?? 3),
        max_verify_attempts: Number(parsed.pipeline?.max_verify_attempts ?? 2),
      },
      dashboard: {
        port: Number(parsed.dashboard?.port ?? 3000),
      },
    };
  }
  return _config;
}

export function getTargetForRepo(repo: string): Target {
  const config = getConfig();
  const target = config.targets.find((t) => t.repo === repo);
  if (!target) throw new Error(`No target configured for repo: ${repo}`);
  return target;
}
