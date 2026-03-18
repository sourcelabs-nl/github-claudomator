import { spawn, ChildProcess } from "child_process";
import path from "path";
import { appendTicketLog, setTicketPid, getTicketPid } from "./db";
import { getConfig } from "./config";

const SCRIPTS_DIR = path.join(process.cwd(), "..", "scripts");

/** Build isolation env vars from config for pipeline scripts. */
function isolationEnv(): Record<string, string> {
  const { isolation } = getConfig();
  const env: Record<string, string> = { ISOLATION_MODE: isolation.mode };
  if (isolation.mode === "docker") {
    env.DOCKER_IMAGE = isolation.docker.image;
    env.DOCKER_CACHE_MOUNTS = isolation.docker.cache_mounts.join(",");
  }
  return env;
}

// Track running processes by ticket ID
const runningProcesses = new Map<number, ChildProcess>();

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}


export function runScript(
  scriptName: string,
  args: string[],
  env?: Record<string, string>,
  ticketId?: number
): Promise<RunResult> {
  return new Promise((resolve) => {
    const scriptPath = path.join(SCRIPTS_DIR, scriptName);
    const child = spawn("bash", [scriptPath, ...args], {
      cwd: path.join(process.cwd(), ".."),
      env: { ...process.env, ...isolationEnv(), ...env },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });

    if (ticketId) {
      runningProcesses.set(ticketId, child);
      if (child.pid) setTicketPid(ticketId, child.pid);
    }

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (data: Buffer) => {
      const chunk = data.toString();
      stdout += chunk;
      if (ticketId) {
        appendTicketLog(ticketId, "stdout", chunk);
      }
    });

    child.stderr.on("data", (data: Buffer) => {
      const chunk = data.toString();
      stderr += chunk;
      if (ticketId) {
        appendTicketLog(ticketId, "stderr", chunk);
      }
    });

    child.on("close", (code) => {
      if (ticketId) {
        runningProcesses.delete(ticketId);
        setTicketPid(ticketId, null);
      }
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });

    child.on("error", (err) => {
      if (ticketId) {
        runningProcesses.delete(ticketId);
        setTicketPid(ticketId, null);
      }
      resolve({ exitCode: 1, stdout, stderr: stderr + "\n" + err.message });
    });
  });
}

/** Clean up worktree and local branch for a ticket. Logs errors instead of throwing. */
export async function cleanupWorktree(issueNumber: number, title: string, repo: string): Promise<void> {
  try {
    await runScript("restart-ticket.sh", [String(issueNumber), title], { REPO: repo });
  } catch (err) {
    console.error(`Worktree cleanup failed for #${issueNumber}:`, err);
  }
}

export function interruptScript(ticketId: number): boolean {
  const child = runningProcesses.get(ticketId);

  // Resolve PID from in-memory map or DB (for orphaned processes after restart)
  const pid = child?.pid ?? getTicketPid(ticketId);
  if (!pid) return false;

  // Kill the entire process group to catch child processes (e.g. claude)
  try {
    process.kill(-pid, "SIGTERM");
  } catch (err) {
    console.error(`Failed to kill process group -${pid}, falling back to direct kill:`, err);
    if (child) {
      child.kill("SIGTERM");
    } else {
      try { process.kill(pid, "SIGTERM"); } catch (e) { console.error(`Failed to kill pid ${pid}:`, e); }
    }
  }

  // Escalate to SIGKILL after 3 seconds if still running
  setTimeout(() => {
    try {
      process.kill(-pid, 0); // check if still alive
      console.error(`Process group -${pid} still alive after SIGTERM, sending SIGKILL`);
      process.kill(-pid, "SIGKILL");
    } catch {
      // Process already dead — good
    }
  }, 3000);

  if (child) runningProcesses.delete(ticketId);
  setTicketPid(ticketId, null);

  return true;
}


/** Check if a process is still running — works across dashboard restarts. */
export function isRunning(ticketId: number): boolean {
  if (runningProcesses.has(ticketId)) return true;

  // Check DB for a persisted PID (orphaned process from before restart)
  const pid = getTicketPid(ticketId);
  if (!pid) return false;

  try {
    process.kill(pid, 0); // signal 0 = just check if alive
    return true;
  } catch {
    // Process is dead — clean up stale PID
    setTicketPid(ticketId, null);
    return false;
  }
}
