import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Instruct", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("instruct on implemented ticket re-runs with instructions", async ({ page }) => {
    const ticketId = await seedTicket(page, {
      state: "implemented",
      issue_number: 104,
      title: "Instruct test ticket",
      pr_url: "https://github.com/test-org/test-repo/pull/100",
      implementation_summary: "Initial implementation done",
    });

    await page.goto("/");
    await expect(page.locator("text=Instruct test ticket")).toBeVisible();

    // Click Instruct button
    await page.click("button:has-text('Instruct')");

    // Type instructions
    await page.fill("textarea", "Please add error handling");

    // Submit with the "Run" button inside the dialog (use exact match)
    await page.getByRole("button", { name: "Run", exact: true }).click();

    // Should transition to implementing then back to implemented
    await waitForState(page, ticketId, "implemented", 20_000);
  });
});
