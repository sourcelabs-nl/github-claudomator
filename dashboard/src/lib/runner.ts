import { spawn, ChildProcess } from "child_process";
import path from "path";
import { appendTicketLog, getDb } from "./db";

const SCRIPTS_DIR = path.join(process.cwd(), "..", "scripts");

// Track running processes by ticket ID
const runningProcesses = new Map<number, ChildProcess>();

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function setTicketPid(ticketId: number, pid: number | null): void {
  getDb().prepare("UPDATE tickets SET pid = ? WHERE id = ?").run(pid, ticketId);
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
      env: { ...process.env, ...env },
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

function getTicketPid(ticketId: number): number | null {
  const row = getDb().prepare("SELECT pid FROM tickets WHERE id = ?").get(ticketId) as { pid: number | null } | undefined;
  return row?.pid ?? null;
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
