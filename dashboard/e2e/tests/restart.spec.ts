import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Restart", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("reset resets ticket to ready state", async ({ page }) => {
    const ticketId = await seedTicket(page, {
      state: "implemented",
      issue_number: 107,
      title: "Restart test ticket",
      pr_url: "https://github.com/test-org/test-repo/pull/100",
      implementation_summary: "Done",
    });

    await page.goto("/");
    await expect(page.locator("text=Restart test ticket")).toBeVisible();

    // Accept the confirmation dialog
    page.on("dialog", (dialog) => dialog.accept());

    // Open the three-dot overflow menu
    const ticketCard = page.locator("text=Restart test ticket").locator("xpath=ancestor::div[contains(@class, 'border')]");
    await ticketCard.locator("button").filter({ hasText: "⋯" }).click();

    // Click "Reset" from the dropdown menu
    await page.locator("button").filter({ hasText: "Reset" }).click();

    await waitForState(page, ticketId, "ready", 10_000);
  });
});
