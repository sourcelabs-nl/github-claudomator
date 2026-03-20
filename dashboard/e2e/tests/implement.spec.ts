import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Implement", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("implement assessed ticket creates PR and shows implemented state", async ({ page }) => {
    const ticketId = await seedTicket(page, { state: "assessed", issue_number: 101, title: "Implement test ticket" });

    await page.goto("/");
    await expect(page.locator("text=Implement test ticket")).toBeVisible();

    // Click the Implement button on the ticket card
    await page.click("button:has-text('Implement')");

    // The dialog opens. Click the green "Implement" button inside it.
    // The dialog has a Cancel and Implement button; we want the second one.
    await page.locator(".fixed button:has-text('Implement')").click();

    // Wait for ticket to reach implemented state
    await waitForState(page, ticketId, "implemented");

    await page.goto("/");
    await expect(page.locator("text=Implemented")).toBeVisible({ timeout: 5_000 });
    await expect(page.locator("text=Review PR")).toBeVisible();
  });
});
