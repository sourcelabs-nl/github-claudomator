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
  if (!child) return false;
  // Kill the entire process group to catch child processes (e.g. claude)
  try {
    process.kill(-child.pid!, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  return true;
}

export function isRunning(ticketId: number): boolean {
  return runningProcesses.has(ticketId);
}
