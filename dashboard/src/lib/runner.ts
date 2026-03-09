import { spawn, ChildProcess } from "child_process";
import path from "path";
import { appendTicketLog } from "./db";

const SCRIPTS_DIR = path.join(process.cwd(), "..", "scripts");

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
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });

    if (ticketId) {
      runningProcesses.set(ticketId, child);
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
      if (ticketId) runningProcesses.delete(ticketId);
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });

    child.on("error", (err) => {
      if (ticketId) runningProcesses.delete(ticketId);
      resolve({ exitCode: 1, stdout, stderr: stderr + "\n" + err.message });
    });
  });
}

export function interruptScript(ticketId: number): boolean {
  const child = runningProcesses.get(ticketId);
  if (!child || !child.pid) return false;

  const pid = child.pid;

  // Kill the entire process group to catch child processes (e.g. claude)
  try {
    process.kill(-pid, "SIGTERM");
  } catch (err) {
    console.error(`Failed to kill process group -${pid}, falling back to direct kill:`, err);
    child.kill("SIGTERM");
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

  return true;
}

export function isRunning(ticketId: number): boolean {
  return runningProcesses.has(ticketId);
}
