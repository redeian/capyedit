import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Tab indent / outdent shortcuts", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("Tab indents a bullet list item in rendered mode without losing focus", async ({
    page,
  }) => {
    // Create a two-item bullet list via Source mode, then switch to Visual.
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("- First\n- Second", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByText("Visual").click();
    await page.waitForTimeout(400);

    await expect(editor.locator("ul ul")).toHaveCount(0);

    // Put the cursor in the "Second" item and press Tab to indent it
    await editor.locator("p", { hasText: "Second" }).click();
    await page.waitForTimeout(150);
    await page.keyboard.press("Tab");
    await page.waitForTimeout(300);

    // "Second" is now nested under "First"
    await expect(editor.locator("ul ul")).toHaveCount(1);
    await expect(editor.locator("ul ul li")).toContainText("Second");

    // Focus stayed inside the editor — it must NOT have jumped to a checkbox
    // or a control button.
    const activeTag = await page.evaluate(
      () => document.activeElement?.tagName,
    );
    expect(activeTag).not.toBe("INPUT");
    expect(activeTag).not.toBe("BUTTON");

    // Shift+Tab outdents it back
    await page.keyboard.press("Shift+Tab");
    await page.waitForTimeout(300);
    await expect(editor.locator("ul ul")).toHaveCount(0);
  });

  test("Tab inserts two spaces in raw mode and Shift+Tab outdents", async ({
    page,
  }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await page.waitForTimeout(100);

    // Tab then type — should produce two leading spaces
    await page.keyboard.press("Tab");
    await editor.type("hello", { delay: 20 });
    await page.waitForTimeout(200);

    await expect(editor.locator("p").first()).toHaveText("  hello");

    // Shift+Tab removes the two leading spaces (cursor is at end of line)
    await page.keyboard.press("Shift+Tab");
    await page.waitForTimeout(200);

    await expect(editor.locator("p").first()).toHaveText("hello");
  });
});