import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Slash command menu", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("Cmd+/ opens the slash command menu", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.press("Meta+/");

    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();
  });

  test("typing ai in the slash menu opens the AI dialog", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.press("Meta+/");

    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();
    await filterInput.fill("ai");
    await page.keyboard.press("Enter");

    await expect(page.getByPlaceholder("Ask AI or give instructions…")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Ollama Assistant|Hermes Agent/i })).toBeVisible();
  });

  test("typing hermes in the slash menu opens the Hermes dialog", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.press("Meta+/");

    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();
    await filterInput.fill("hermes");
    await page.keyboard.press("Enter");

    await expect(page.getByText("Hermes Agent")).toBeVisible();
  });

  test("Cmd+Shift+/ opens the AI popup directly", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.press("Meta+Shift+/");

    await expect(page.getByPlaceholder("Ask AI or give instructions…")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Ollama Assistant|Hermes Agent/i })).toBeVisible();
  });

  test("inline formatting items are available in the slash menu", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.press("Meta+/");

    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();

    await filterInput.fill("inline");
    await expect(page.getByText("Inline Code", { exact: true })).toBeVisible();

    await filterInput.fill("bold");
    await expect(page.getByText("Bold", { exact: true })).toBeVisible();

    await filterInput.fill("italic");
    await expect(page.getByText("Italic", { exact: true })).toBeVisible();

    await filterInput.fill("strike");
    await expect(page.getByText("Strikethrough", { exact: true })).toBeVisible();
  });

  test("slash menu stays closed when switching from render to source and back", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await page.keyboard.press("Meta+/");

    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();

    // Toggle to source mode and back to render mode while the menu is open
    await page.getByText("Source").click();
    await page.waitForTimeout(300);
    await page.getByText("Visual").click();
    await page.waitForTimeout(300);

    // The slash menu must not reopen after returning to render view
    await expect(filterInput).not.toBeVisible();
  });
});
