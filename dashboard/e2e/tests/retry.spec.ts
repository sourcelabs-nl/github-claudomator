import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Retry", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("retry blocked ticket re-runs the failed stage", async ({ page }) => {
    const ticketId = await seedTicket(page, {
      state: "blocked",
      issue_number: 108,
      title: "Retry test ticket",
      assessment_summary: "Assessed successfully",
      plan_summary: "Plan created",
    });

    await page.goto("/");
    await expect(page.locator("text=Retry test ticket")).toBeVisible();

    // The button says "Restart Plan"
    await page.click("button:has-text('Restart Plan')");

    // Click Run in the dialog (use exact match to avoid matching status badge)
    await page.getByRole("button", { name: "Run", exact: true }).click();

    // Retry plan should reach "planned" state
    await waitForState(page, ticketId, "planned", 20_000);
  });
});
