import { test, expect } from "@playwright/test";
import { resetDatabase, waitForState } from "../setup/test-helpers";

test.describe("Scan", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase(page);
  });

  test("clicking refresh discovers tickets from project board", async ({ page }) => {
    await page.goto("/");

    // Click the sync/refresh button
    await page.click('[title="Sync issues from GitHub"]');

    // Wait for ticket to appear (the scan creates a "ready" ticket from the project board fixture)
    await expect(page.locator("text=Add health check endpoint")).toBeVisible({ timeout: 15_000 });
  });
});
