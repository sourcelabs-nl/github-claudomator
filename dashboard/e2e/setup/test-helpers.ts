import { type Page } from "@playwright/test";

const BASE_URL = "http://localhost:3001";

/** Seed a ticket directly via the API reset + scan flow, or by direct DB insert via API. */
export async function seedTicket(
  page: Page,
  overrides: {
    state?: string;
    issue_number?: number;
    title?: string;
    assessment_summary?: string;
    plan_summary?: string;
    pr_url?: string;
    implementation_summary?: string;
    complexity?: string;
  } = {},
): Promise<number> {
  // Use the test configure endpoint to seed a ticket
  // Retry seed request to handle transient server errors after database reset
  for (let attempt = 0; attempt < 3; attempt++) {
    const resp = await page.request.post(`${BASE_URL}/api/test/seed`, {
      data: {
        issue_number: overrides.issue_number ?? 42,
        repo: "test-org/test-repo",
        title: overrides.title ?? "Add health check endpoint",
        state: overrides.state ?? "assessed",
        assessment_summary: overrides.assessment_summary ?? "Test assessment summary",
        plan_summary: overrides.plan_summary,
        pr_url: overrides.pr_url,
        implementation_summary: overrides.implementation_summary,
        complexity: overrides.complexity ?? "simple",
      },
    });
    if (resp.ok()) {
      const body = await resp.json();
      return body.id;
    }
    // Server may be recovering from reset, wait and retry
    await page.waitForTimeout(500);
  }
  throw new Error("Failed to seed ticket after 3 attempts");
}

/** Configure which fixture a script should return. */
export async function setFixture(
  page: Page,
  scriptName: string,
  fixture: string,
): Promise<void> {
  await page.request.post(`${BASE_URL}/api/test/configure`, {
    data: { scriptName, fixture },
  });
}

/** Clear all fixture overrides. */
export async function clearFixtures(page: Page): Promise<void> {
  await page.request.post(`${BASE_URL}/api/test/configure`, {
    data: { clear: true },
  });
}

/** Wait for a ticket to reach a specific state by polling the API. */
export async function waitForState(
  page: Page,
  ticketId: number,
  expectedState: string,
  timeoutMs = 15_000,
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const resp = await page.request.get(`${BASE_URL}/api/tickets`);
    const tickets = await resp.json();
    const ticket = tickets.find((t: { id: number }) => t.id === ticketId);
    if (ticket?.state === expectedState) return;
    await page.waitForTimeout(500);
  }
  throw new Error(`Ticket ${ticketId} did not reach state "${expectedState}" within ${timeoutMs}ms`);
}

/** Get a ticket's current state from the API. */
export async function getTicketState(
  page: Page,
  ticketId: number,
): Promise<string | undefined> {
  const resp = await page.request.get(`${BASE_URL}/api/tickets`);
  const tickets = await resp.json();
  const ticket = tickets.find((t: { id: number }) => t.id === ticketId);
  return ticket?.state;
}

/** Reset the test database between tests. */
export async function resetDatabase(page: Page): Promise<void> {
  await page.request.post(`${BASE_URL}/api/reset`);
}
