import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Recent Files", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    // Clear localStorage before each test
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await page.evaluate(() => localStorage.removeItem("capyedit-recent-files"));
  });

  test("recent files section appears after opening a file", async ({ page }) => {
    // Reload to get clean state
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });

    // Recent section should not be visible with empty list
    await expect(page.getByText("Recent")).not.toBeVisible();

    // Open a file via the mock dialog (triggers addRecentFile via fileState.path change)
    const openButton = page.locator('button[title*="Open file"]');
    await openButton.click();

    // Wait for the mock to return and state to update
    await page.waitForTimeout(500);

    // The recent files section should now appear
    await expect(page.getByText("Recent")).toBeVisible();
  });

  test("recent files persist across page reload", async ({ page }) => {
    // Open a file to add to recents
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);

    // Verify recent section is visible
    await expect(page.getByText("Recent")).toBeVisible();

    // Reload the page
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });

    // Recent files should still be visible (persisted in localStorage)
    await expect(page.getByText("Recent")).toBeVisible();
  });

  test("can remove individual recent file", async ({ page }) => {
    // Open a file to add to recents
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);

    // Hover over the recent file item to reveal the remove button
    const recentItem = page.getByText("test.md").first();
    await recentItem.hover();

    // Click the remove (X) button
    const removeButton = page.locator('button[title="Remove from recent"]').first();
    await removeButton.click();
    await page.waitForTimeout(200);

    // Recent section should disappear since list is now empty
    await expect(page.getByText("Recent")).not.toBeVisible();
  });

  test("can clear all recent files", async ({ page }) => {
    // Open a file to add to recents
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);

    // Click "Clear all"
    await page.getByText("Clear all").click();
    await page.waitForTimeout(200);

    // Recent section should disappear
    await expect(page.getByText("Recent")).not.toBeVisible();
  });
});
