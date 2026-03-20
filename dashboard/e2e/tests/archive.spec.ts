import { test, expect } from "@playwright/test";
import { seedTicket, waitForState, resetDatabase } from "../setup/test-helpers";

test.describe("Archive", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("archive implemented ticket marks it as archived", async ({ page }) => {
    const ticketId = await seedTicket(page, {
      state: "implemented",
      issue_number: 105,
      title: "Archive test ticket",
      pr_url: "https://github.com/test-org/test-repo/pull/100",
      implementation_summary: "Done",
    });

    await page.goto("/");
    await expect(page.locator("text=Archive test ticket")).toBeVisible();

    // Accept confirmation dialog
    page.on("dialog", (dialog) => dialog.accept());

    // Click Archive button
    await page.click("button:has-text('Archive')");

    await waitForState(page, ticketId, "archived", 10_000);
  });
});
