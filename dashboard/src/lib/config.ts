import fs from "fs";
import path from "path";
import YAML from "yaml";

export interface AppConfig {
  target: {
    repo: string;
    project_name?: string;
    project_number: number;
    columns: {
      ready: string;
      in_progress: string;
    };
  };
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

    if (!parsed?.target?.repo) throw new Error("config.yaml: missing target.repo");
    if (!parsed?.target?.project_number) throw new Error("config.yaml: missing target.project_number");
    if (!parsed?.target?.columns?.ready) throw new Error("config.yaml: missing target.columns.ready");
    if (!parsed?.target?.columns?.in_progress) throw new Error("config.yaml: missing target.columns.in_progress");

    _config = {
      target: {
        repo: parsed.target.repo,
        project_name: parsed.target.project_name,
        project_number: Number(parsed.target.project_number),
        columns: {
          ready: parsed.target.columns.ready,
          in_progress: parsed.target.columns.in_progress,
        },
      },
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
