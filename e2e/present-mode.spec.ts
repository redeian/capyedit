import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Present Mode", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("enters present mode via toolbar button and shows first slide", async ({ page }) => {
    // Switch to Source mode to type raw markdown
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Slide One\n---\n# Slide Two", { delay: 20 });
    await page.waitForTimeout(300);

    // Click present button
    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    // Verify overlay is visible with first slide content
    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText("Slide One");
  });

  test("navigates slides with arrow keys", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Slide Alpha\n---\n# Slide Beta", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toContainText("Slide Alpha");

    // Navigate to next slide
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
    await expect(overlay).toContainText("Slide Beta");

    // Navigate back
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(400);
    await expect(overlay).toContainText("Slide Alpha");
  });

  test("exits present mode with Escape", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Presentation Slide", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    await expect(overlay).not.toBeVisible();
    // Editor should be visible again
    await expect(page.locator(".ProseMirror")).toBeVisible();
  });

  test("enters present mode with Cmd+Shift+P shortcut", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Shortcut Slide", { delay: 20 });
    await page.waitForTimeout(300);

    await page.keyboard.press("Meta+Shift+p");
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText("Shortcut Slide");
  });

  test("shows slide number indicator", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# A\n---\n# B\n---\n# C", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const slideNumber = page.getByTestId("present-slide-number");
    await expect(slideNumber).toContainText("1 / 3");
  });

  test("renders tables in present mode", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Table Slide\n\n| Name | Value |\n|------|-------|\n| Foo  | 42    |", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText("Table Slide");
    await expect(overlay).toContainText("Name");
    await expect(overlay).toContainText("Value");
    await expect(overlay).toContainText("Foo");
    await expect(overlay).toContainText("42");
  });

  test("can advance from long slide that overflows", async ({ page }) => {
    // Create a slide with lots of content (longer than viewport)
    // followed by a second slide
    const longContent = "# Long Slide\n\n" +
      Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of content`.repeat(3)).join("\n\n") +
      "\n---\n# Short Slide";

    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type(longContent, { delay: 5 });
    await page.waitForTimeout(500);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toContainText("Long Slide");

    // Press ArrowDown multiple times to scroll through the long slide
    // then advance to the next slide
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(200);
    }

    // Should have advanced to "Short Slide"
    await expect(overlay).toContainText("Short Slide");
  });
});
