import { spawn } from "child_process";
import path from "path";
import { appendTicketLog } from "./db";

const SCRIPTS_DIR = path.join(process.cwd(), "..", "scripts");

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
    });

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
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });

    child.on("error", (err) => {
      resolve({ exitCode: 1, stdout, stderr: stderr + "\n" + err.message });
    });
  });
}
