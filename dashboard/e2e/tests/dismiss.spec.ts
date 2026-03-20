import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Dismiss", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("dismiss ticket marks it as dismissed", async ({ page }) => {
    const ticketId = await seedTicket(page, { state: "assessed", issue_number: 106, title: "Dismiss test ticket" });

    await page.goto("/");
    await expect(page.locator("text=Dismiss test ticket")).toBeVisible();

    // Accept the confirmation dialog
    page.on("dialog", (dialog) => dialog.accept());

    // The three-dot menu button is rendered with &#8943;
    // Find the ticket card and click the menu button within it
    const ticketCard = page.locator("text=Dismiss test ticket").locator("xpath=ancestor::div[contains(@class, 'border')]");
    // The menu button is a small button with the ⋯ character
    await ticketCard.locator("button").filter({ hasText: "⋯" }).click();

    // Click Dismiss from the dropdown menu
    await page.locator("button").filter({ hasText: "Dismiss" }).click();

    await waitForState(page, ticketId, "dismissed", 10_000);
  });
});
