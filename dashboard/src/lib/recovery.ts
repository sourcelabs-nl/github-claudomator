import { execSync } from "child_process";
import { getTicketsByStates, getLastTicketLogTime, getTicketLogsByStream, updateTicketState, addNotification, getAllTickets } from "./db";
import type { Ticket, TicketState } from "./db";
import { isRunning } from "./runner";
import { getConfig } from "./config";

const ACTIVE_STATES: TicketState[] = ["implementing", "planning", "assessing"];
const STALE_THRESHOLD_MS = 10 * 60 * 1000; // 10 minutes with no log activity

let lastRecoveryRun = 0;
const THROTTLE_MS = 30_000; // run at most every 30 seconds

export function recoverStuckTickets(): void {
  const now = Date.now();
  if (now - lastRecoveryRun < THROTTLE_MS) return;
  lastRecoveryRun = now;

  const stuckTickets = getTicketsByStates(ACTIVE_STATES);

  if (stuckTickets.length === 0) return;

  for (const ticket of stuckTickets) {
    // Check if the last log entry is old enough to consider the process dead
    const lastLogCreatedAt = getLastTicketLogTime(ticket.id);

    if (!lastLogCreatedAt) continue;

    const lastLogTime = new Date(lastLogCreatedAt + "Z").getTime();
    if (now - lastLogTime < STALE_THRESHOLD_MS) continue;

    // Skip if the process is still tracked as running
    if (isRunning(ticket.id)) continue;

    // Collect all stdout for this ticket
    const logs = getTicketLogsByStream(ticket.id, "stdout");

    const stdout = logs.map((l) => l.content).join("");

    // Try to extract the last JSON block
    let parsed;
    try {
      const lastJsonStart = stdout.lastIndexOf("\n{");
      const jsonStr = lastJsonStart >= 0 ? stdout.slice(lastJsonStart) : stdout;
      parsed = JSON.parse(jsonStr.trim());
    } catch {
      // No valid JSON found — mark as blocked
      updateTicketState(ticket.id, "blocked", {
        questions: `Process appears to have died without producing a result (stuck in '${ticket.state}')`,
      });
      addNotification(ticket.id, "blocked", `Recovered stuck ticket #${ticket.issue_number} — marked as blocked`);
      continue;
    }

    recoverFromResult(ticket, parsed);
  }
}

function recoverFromResult(ticket: Ticket, result: Record<string, unknown>): void {
  switch (ticket.state) {
    case "implementing":
      recoverImplementing(ticket, result);
      break;
    case "planning":
      recoverPlanning(ticket, result);
      break;
    case "assessing":
      recoverAssessing(ticket, result);
      break;
  }
}

function recoverImplementing(ticket: Ticket, result: Record<string, unknown>): void {
  if (result.status === "success" && result.pr_url) {
    updateTicketState(ticket.id, "implemented", {
      pr_url: result.pr_url as string,
      implementation_summary: (result.summary as string) ?? "",
    });
    addNotification(ticket.id, "implemented", `Recovered: PR created for #${ticket.issue_number}: ${result.pr_url}`);
  } else {
    updateTicketState(ticket.id, "blocked", {
      questions: (result.error as string) ?? "Implementation failed (recovered from stuck state)",
    });
    addNotification(ticket.id, "blocked", `Recovered: implementation blocked for #${ticket.issue_number}`);
  }
}

function recoverPlanning(ticket: Ticket, result: Record<string, unknown>): void {
  if (result.status === "error") {
    updateTicketState(ticket.id, "blocked", {
      questions: `Planning error: ${result.error}`,
    });
    addNotification(ticket.id, "blocked", `Recovered: planning failed for #${ticket.issue_number}`);
  } else if (result.status === "has_doubts" || result.status === "needs_clarification") {
    const items = (result.doubts ?? result.questions ?? []) as string[];
    const text = items.join("\n");
    updateTicketState(ticket.id, "needs_clarification", { questions: text });
    addNotification(ticket.id, "needs_clarification", `Recovered: planning needs clarification for #${ticket.issue_number}`);
  } else {
    const summary = (result.summary as string) ?? "";
    const prUrl = (result.pr_url as string) ?? "";
    updateTicketState(ticket.id, "plan_ready", { plan_summary: summary, pr_url: prUrl });
    addNotification(ticket.id, "plan_ready", `Recovered: plan ready for #${ticket.issue_number}${prUrl ? ` — ${prUrl}` : ""}`);
  }
}

function recoverAssessing(ticket: Ticket, result: Record<string, unknown>): void {
  if (result.status === "needs_clarification") {
    const questions = (result.questions as string[])?.join("\n") ?? "";
    updateTicketState(ticket.id, "needs_clarification", { questions });
    addNotification(ticket.id, "needs_clarification", `Recovered: ticket #${ticket.issue_number} needs clarification`);
  } else {
    const summary = (result.summary as string) ?? "";
    updateTicketState(ticket.id, "assessed", { assessment_summary: summary });
    addNotification(ticket.id, "assessed", `Recovered: ticket #${ticket.issue_number} assessed and ready`);
  }
}

const WORKTREE_STATES: TicketState[] = ["planning", "plan_ready", "approved", "implementing", "implemented"];

/** Remove Docker containers matching the automation-* naming convention that don't belong to active tickets. */
export function cleanupOrphanedContainers(): void {
  const { isolation } = getConfig();
  if (isolation.mode !== "docker") return;

  try {
    const output = execSync('docker ps -a --filter "name=automation-" --format "{{.Names}}"', {
      encoding: "utf-8",
      timeout: 5000,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    if (!output) return;

    const containers = output.split("\n");
    const tickets = getAllTickets();
    const activeIssueNumbers = new Set(
      tickets.filter((t) => WORKTREE_STATES.includes(t.state as TicketState)).map((t) => t.issue_number),
    );

    for (const name of containers) {
      // Extract issue number from container name: automation-issue-42-...
      const match = name.match(/^automation-issue-(\d+)-/);
      if (!match) continue;
      const issueNumber = parseInt(match[1], 10);
      if (!activeIssueNumbers.has(issueNumber)) {
        console.log(`Removing orphaned Docker container: ${name}`);
        execSync(`docker rm -f ${name}`, { encoding: "utf-8", timeout: 5000, stdio: "pipe" });
      }
    }
  } catch (err) {
    console.error("Failed to clean up orphaned Docker containers:", err);
  }
}
