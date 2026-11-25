import { test, expect, type Page } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

async function openRecentTab(page: Page) {
  await page.locator("aside").getByRole("button", { name: /^Recent\b/ }).click();
}

test.describe("Recent Files", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await page.evaluate(() => localStorage.removeItem("capyedit-recent-files"));
    await page.locator('button[title*="Toggle sidebar"]').click();
  });

  test("recent files section appears after opening a file", async ({ page }) => {
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await page.locator('button[title*="Toggle sidebar"]').click();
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
    await page.locator('button[title*="Toggle sidebar"]').click();
    await expect(page.getByText("Recent")).toBeVisible();
  });

  test("can remove individual recent file", async ({ page }) => {
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);
    await openRecentTab(page);
    const recentItem = page.locator('aside [title="/mock/path/test.md"]');
    await expect(recentItem).toBeVisible();
    await recentItem.hover();
    await page.locator('aside button[title="Remove"]').first().click();
    await expect(page.locator("aside").getByRole("button", { name: /^Recent\b/ })).not.toBeVisible();
  });

  test("can clear all recent files", async ({ page }) => {
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);
    await openRecentTab(page);

    const footer = page.getByTestId("recent-drawer-footer");
    await expect(footer).toBeVisible();

    // First click: "Clear all" changes to "Clear?"
    await footer.getByRole("button", { name: "Clear all" }).click();

    // Second click: confirm
    await footer.getByRole("button", { name: "Clear?" }).click();

    await expect(page.locator("aside").getByRole("button", { name: /^Recent\b/ })).not.toBeVisible();
  });

  test("outline updates when opening a file from recent files", async ({ page }) => {
    const editor = page.locator(".ProseMirror");

    // Open the mock file so it appears in Recent and set the initial outline.
    await page.locator('button[title*="Open file"]').click();
    await page.waitForTimeout(500);
    await expect(page.locator("aside").getByRole("button", { name: /^Recent\b/ })).toBeVisible();
    await expect(page.locator("nav button")).toContainText("Mock Content");

    // Type a different heading in the editor.
    await editor.click();
    await editor.fill("# Typed Heading\n\nSome content.");
    await expect(page.locator("nav button")).toContainText("Typed Heading");

    // Re-open the same file from Recent — outline should reset to the file's headings.
    await openRecentTab(page);
    await page.locator('aside [title="/mock/path/test.md"]').click();
    await page.waitForTimeout(500);
    await page.locator("aside").getByRole("button", { name: /^Outline\b/ }).click();
    await expect(page.locator("nav button")).toContainText("Mock Content");
    await expect(page.locator("nav button")).not.toContainText("Typed Heading");
  });
});
