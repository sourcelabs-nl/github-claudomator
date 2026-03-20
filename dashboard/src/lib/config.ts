import fs from "fs";
import path from "path";
import { execSync } from "child_process";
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

export type IsolationMode = "sandbox" | "docker" | "none";

export interface DockerSecurity {
  cap_drop_all: boolean;
  no_new_privileges: boolean;
  read_only: boolean;
}

export interface DockerResources {
  memory: string;
  cpus: string;
  pids_limit: number;
}

export interface DockerSocketProxy {
  enabled: boolean;
}

export interface IsolationConfig {
  mode: IsolationMode;
  docker: {
    image: string;
    cache_mounts: string[];
    security: DockerSecurity;
    resources: DockerResources;
    socket_proxy: DockerSocketProxy;
  };
}

export interface AppConfig {
  instance_id: string;
  data_dir: string;
  targets: Target[];
  pipeline: {
    max_concurrent_pipelines: number;
    max_impl_attempts: number;
    max_verify_attempts: number;
  };
  isolation: IsolationConfig;
  dashboard: {
    port: number;
  };
  git?: {
    user_name?: string;
    user_email?: string;
  };
}

let _config: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!_config) {
    const configPath = process.env.CONFIG_PATH ?? path.join(process.cwd(), "..", "config.yaml");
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

    const rawMode = String(process.env.ISOLATION_MODE ?? parsed.isolation?.mode ?? "sandbox");
    const isolationMode: IsolationMode = (rawMode === "docker" || rawMode === "none") ? rawMode : "sandbox";

    const projectRoot = path.join(process.cwd(), "..");
    const rawDataDir = process.env.TEST_DATA_DIR ?? String(parsed.data_dir ?? ".");
    const dataDir = path.isAbsolute(rawDataDir)
      ? rawDataDir
      : path.resolve(projectRoot, rawDataDir);

    // Auto-create data directory if it doesn't exist
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const gitConfig = parsed.git
      ? {
          user_name: parsed.git.user_name ? String(parsed.git.user_name) : undefined,
          user_email: parsed.git.user_email ? String(parsed.git.user_email) : undefined,
        }
      : undefined;

    _config = {
      instance_id: String(instanceId),
      data_dir: dataDir,
      targets,
      git: gitConfig,
      pipeline: {
        max_concurrent_pipelines: Number(parsed.pipeline?.max_concurrent_pipelines ?? 3),
        max_impl_attempts: Number(parsed.pipeline?.max_impl_attempts ?? 3),
        max_verify_attempts: Number(parsed.pipeline?.max_verify_attempts ?? 2),
      },
      isolation: {
        mode: isolationMode,
        docker: {
          image: String(parsed.isolation?.docker?.image ?? "automation-claude:latest"),
          cache_mounts: Array.isArray(parsed.isolation?.docker?.cache_mounts)
            ? parsed.isolation.docker.cache_mounts.map(String)
            : ["~/.m2:/home/claude/.m2", "~/.npm:/home/claude/.npm"],
          security: {
            cap_drop_all: parsed.isolation?.docker?.security?.cap_drop_all !== false,
            no_new_privileges: parsed.isolation?.docker?.security?.no_new_privileges !== false,
            read_only: parsed.isolation?.docker?.security?.read_only !== false,
          },
          resources: {
            memory: String(parsed.isolation?.docker?.resources?.memory ?? "4g"),
            cpus: String(parsed.isolation?.docker?.resources?.cpus ?? "2"),
            pids_limit: Number(parsed.isolation?.docker?.resources?.pids_limit ?? 256),
          },
          socket_proxy: {
            enabled: parsed.isolation?.docker?.socket_proxy?.enabled === true,
          },
        },
      },
      dashboard: {
        port: Number(parsed.dashboard?.port ?? 3000),
      },
    };
  }
  return _config;
}

export interface IsolationHealth {
  mode: IsolationMode;
  healthy: boolean;
  warning?: string;
  helpUrl?: string;
}

export function checkIsolationHealth(): IsolationHealth {
  const { isolation } = getConfig();

  switch (isolation.mode) {
    case "sandbox": {
      const settingsPath = path.join(process.env.HOME ?? "", ".claude", "settings.json");
      try {
        if (fs.existsSync(settingsPath)) {
          const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
          if (settings?.sandbox?.enabled === true) {
            return { mode: "sandbox", healthy: true };
          }
        }
      } catch (err) {
        console.error("Failed to read sandbox settings:", err);
      }
      return { mode: "sandbox", healthy: false, warning: "Sandbox not enabled in ~/.claude/settings.json", helpUrl: "https://github.com/sourcelabs-nl/github-claudomator/blob/main/README.md#4-configure-isolation" };
    }
    case "docker": {
      try {
        execSync("docker info", { encoding: "utf-8", timeout: 5000, stdio: "pipe" });
        return { mode: "docker", healthy: true };
      } catch (err) {
        console.error("Docker health check failed:", err);
        return { mode: "docker", healthy: false, warning: "Docker is not running", helpUrl: "https://github.com/sourcelabs-nl/github-claudomator/blob/main/README.md#4-configure-isolation" };
      }
    }
    case "none":
      // When running inside a Docker container, the container itself provides isolation
      if (process.env.RUNNING_IN_DOCKER === "true") {
        return { mode: "none", healthy: true };
      }
      return { mode: "none", healthy: false, warning: "No isolation configured — Claude runs with unrestricted access", helpUrl: "https://github.com/sourcelabs-nl/github-claudomator/blob/main/README.md#4-configure-isolation" };
  }
}

export function getTargetForRepo(repo: string): Target {
  const config = getConfig();
  const target = config.targets.find((t) => t.repo === repo);
  if (!target) throw new Error(`No target configured for repo: ${repo}`);
  return target;
}
