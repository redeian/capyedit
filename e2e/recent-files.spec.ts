import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Recent Files", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await page.evaluate(() => localStorage.removeItem("capyedit-recent-files"));
  });

  test("recent files section appears after opening a file", async ({ page }) => {
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await expect(page.getByText("Recent")).not.toBeVisible();
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);
    await expect(page.getByText("Recent")).toBeVisible();
  });

  test("recent files persist across page reload", async ({ page }) => {
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);
    await expect(page.getByText("Recent")).toBeVisible();
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await expect(page.getByText("Recent")).toBeVisible();
  });

  test("can remove individual recent file", async ({ page }) => {
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);
    const recentItem = page.getByText("test").first();
    await recentItem.hover();
    await page.waitForTimeout(100);
    await page.locator('button[title="Remove"]').first().click();
    await page.waitForTimeout(200);
    await expect(page.getByText("Recent")).not.toBeVisible();
  });

  test("can clear all recent files", async ({ page }) => {
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);

    // Hover the "Recent" header to reveal the hidden "Clear all" button
    await page.getByText("Recent").hover();
    await page.waitForTimeout(100);

    // First click: "Clear all" changes to "Clear?"
    await page.getByText("Clear all").click();
    await page.waitForTimeout(100);

    // Second click: confirm
    await page.getByText("Clear?").click();
    await page.waitForTimeout(200);

    await expect(page.getByText("Recent")).not.toBeVisible();
  });
});
