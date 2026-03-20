/**
 * Mock implementation of runScript for functional tests.
 * Only loaded when TEST_MODE=true (lazy import in runner.ts).
 *
 * Simulates realistic async behavior: streams stderr lines over time,
 * then resolves with canned stdout/exitCode.
 */
import fs from "fs";
import path from "path";
import { appendTicketLog, setTicketPid } from "./db";

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

// Fixture override: tests can configure what the next runScript call returns
// via POST /api/test/configure
let fixtureOverrides: Map<string, string> = new Map();
const mockPids = new Map<number, { aborted: boolean; resolve: (r: RunResult) => void }>();
let nextMockPid = 90000;

export function setFixtureOverride(scriptName: string, fixtureName: string): void {
  fixtureOverrides.set(scriptName, fixtureName);
}

export function clearFixtureOverrides(): void {
  fixtureOverrides.clear();
}

/** Interrupt a mock process (for testing the interrupt action). */
export function interruptMock(ticketId: number): boolean {
  const mock = mockPids.get(ticketId);
  if (!mock) return false;
  mock.aborted = true;
  mock.resolve({ exitCode: 1, stdout: "", stderr: "Interrupted by user" });
  mockPids.delete(ticketId);
  setTicketPid(ticketId, null);
  return true;
}

/** Check if a mock process is "running". */
export function isMockRunning(ticketId: number): boolean {
  return mockPids.has(ticketId);
}

function loadFixture(scriptName: string): RunResult {
  // Check for test-configured override first
  const overrideFixture = fixtureOverrides.get(scriptName);
  if (overrideFixture) {
    fixtureOverrides.delete(scriptName);
    return loadFixtureFile(overrideFixture);
  }

  // Map script name to default fixture
  const defaultFixtures: Record<string, string> = {
    "assess-ticket.sh": "assess-success",
    "plan-ticket.sh": "plan-success",
    "implement-ticket.sh": "implement-success",
    "instruct-ticket.sh": "implement-success",
    "feedback-ticket.sh": "implement-success",
    "restart-ticket.sh": "restart-success",
  };

  const fixtureName = defaultFixtures[scriptName] ?? "generic-success";
  return loadFixtureFile(fixtureName);
}

function loadFixtureFile(name: string): RunResult {
  const fixturePath = path.join(process.cwd(), "..", "dashboard", "e2e", "fixtures", "scripts", `${name}.json`);
  try {
    const content = fs.readFileSync(fixturePath, "utf-8");
    return JSON.parse(content);
  } catch {
    console.error(`Mock runner: fixture not found: ${fixturePath}, using empty success`);
    return { exitCode: 0, stdout: "{}", stderr: "" };
  }
}

export function mockRunScript(
  scriptName: string,
  _args: string[],
  _env?: Record<string, string>,
  ticketId?: number,
): Promise<RunResult> {
  const fixture = loadFixture(scriptName);

  return new Promise((resolve) => {
    const mockPid = nextMockPid++;
    const mockEntry = { aborted: false, resolve };

    if (ticketId) {
      mockPids.set(ticketId, mockEntry);
      setTicketPid(ticketId, mockPid);
    }

    // Stream stderr lines over time to simulate real behavior
    const stderrLines = fixture.stderr ? fixture.stderr.split("\n").filter(Boolean) : [];
    const streamInterval = stderrLines.length > 0 ? Math.min(200, 1500 / stderrLines.length) : 0;

    let lineIndex = 0;
    const streamNext = () => {
      if (mockEntry.aborted) return;
      if (lineIndex < stderrLines.length) {
        if (ticketId) {
          try {
            appendTicketLog(ticketId, "stderr", stderrLines[lineIndex] + "\n");
          } catch {
            // Ticket may have been deleted by resetDatabase during test cleanup
          }
        }
        lineIndex++;
        setTimeout(streamNext, streamInterval);
      } else {
        // Streaming complete, resolve after a short delay
        setTimeout(() => {
          if (mockEntry.aborted) return;
          if (ticketId) {
            mockPids.delete(ticketId);
            setTicketPid(ticketId, null);
          }
          resolve({ exitCode: fixture.exitCode, stdout: fixture.stdout, stderr: fixture.stderr });
        }, 100);
      }
    };

    if (stderrLines.length > 0) {
      setTimeout(streamNext, 50);
    } else {
      // No stderr to stream, resolve after short delay
      setTimeout(() => {
        if (mockEntry.aborted) return;
        if (ticketId) {
          mockPids.delete(ticketId);
          setTicketPid(ticketId, null);
        }
        resolve({ exitCode: fixture.exitCode, stdout: fixture.stdout, stderr: fixture.stderr });
      }, 200);
    }
  });
}
