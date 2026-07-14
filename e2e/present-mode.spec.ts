import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Present Mode", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("enters presentation mode with Cmd+Shift+P and shows first slide", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.pressSequentially("# Slide 1\n\nContent one\n\n---\n\n# Slide 2\n\nContent two", { delay: 10 });

    // Enter present mode
    await page.keyboard.press("Meta+Shift+P");
    await page.waitForTimeout(500);

    // Should see the first slide heading in the present mode overlay
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Slide 1");
    await expect(page.getByText("1 / 2")).toBeVisible();
  });

  test("navigates slides with arrow keys", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.pressSequentially("# Slide 1\n\n---\n\n# Slide 2\n\n---\n\n# Slide 3", { delay: 10 });

    // Enter present mode
    await page.keyboard.press("Meta+Shift+P");
    await page.waitForTimeout(500);

    // Navigate to slide 2
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(500);
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Slide 2");
    await expect(page.getByText("2 / 3")).toBeVisible();

    // Navigate to slide 3
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(500);
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Slide 3");
    await expect(page.getByText("3 / 3")).toBeVisible();

    // Navigate back to slide 2
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(500);
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Slide 2");
  });

  test("exits presentation mode with Escape", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.pressSequentially("# Hello\n\n---\n\n# World", { delay: 10 });

    // Enter present mode
    await page.keyboard.press("Meta+Shift+P");
    await page.waitForTimeout(500);
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Hello");

    // Exit with Escape
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    // Should be back in editor
    await expect(page.locator(".ProseMirror")).toBeVisible();
    // Present mode overlay should be gone
    await expect(page.locator(".fixed.inset-0.z-50")).toHaveCount(0);
  });

  test("exits presentation mode with Cmd+Shift+P", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.pressSequentially("# Hello\n\n---\n\n# World", { delay: 10 });

    // Enter present mode
    await page.keyboard.press("Meta+Shift+P");
    await page.waitForTimeout(500);
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Hello");

    // Exit with Cmd+Shift+P
    await page.keyboard.press("Meta+Shift+P");
    await page.waitForTimeout(500);

    // Should be back in editor
    await expect(page.locator(".ProseMirror")).toBeVisible();
    await expect(page.locator(".fixed.inset-0.z-50")).toHaveCount(0);
  });

  test("present button in toolbar enters presentation mode", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.pressSequentially("# Hello\n\n---\n\n# World", { delay: 10 });

    // Click the present button
    await page.locator('button[title*="Present"]').click();
    await page.waitForTimeout(500);

    // Should see the first slide
    await expect(page.locator(".fixed.inset-0.z-50 h1")).toContainText("Hello");
  });
});
