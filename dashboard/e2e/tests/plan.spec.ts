import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Plan", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("plan assessed ticket transitions to planned state", async ({ page }) => {
    const ticketId = await seedTicket(page, {
      state: "assessed",
      complexity: "complex",
      issue_number: 103,
      title: "Plan test ticket",
    });

    await page.goto("/");
    await expect(page.locator("text=Plan test ticket")).toBeVisible();

    // Accept any confirmation dialog
    page.on("dialog", (dialog) => dialog.accept());

    // Click Plan button
    await page.click("button:has-text('Plan')");

    // Wait for ticket to reach planned state
    await waitForState(page, ticketId, "planned", 20_000);

    await page.goto("/");
    await expect(page.locator("text=Planned")).toBeVisible({ timeout: 5_000 });
  });
});
