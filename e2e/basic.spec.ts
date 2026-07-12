import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("CapyEdit — basic validation", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    // Wait for the editor to render
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("app loads with Untitled document", async ({ page }) => {
    // The title bar should show "Untitled"
    await expect(page.getByText("Untitled")).toBeVisible();

    // The editor should be present (ProseMirror editor)
    await expect(page.locator(".ProseMirror")).toBeVisible();

    // Title bar buttons should be visible
    await expect(page.locator('button[title*="New file"]')).toBeVisible();
    await expect(page.locator('button[title*="Open file"]')).toBeVisible();
    await expect(page.locator('button[title*="Save"]')).toBeVisible();
  });

  test("sidebar shows Outline section", async ({ page }) => {
    // Sidebar should show "Outline" header
    await expect(page.getByText("Outline")).toBeVisible();

    // With no headings, should show "No headings found"
    await expect(page.getByText("No headings found")).toBeVisible();
  });

  test("can type in the editor", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("Hello, CapyEdit!");

    // Verify content was typed
    await expect(editor).toContainText("Hello, CapyEdit!");
  });

  test("Visual/Source toggle buttons exist", async ({ page }) => {
    await expect(page.getByText("Visual")).toBeVisible();
    await expect(page.getByText("Source")).toBeVisible();
  });

  test("settings menu opens and shows options", async ({ page }) => {
    // Click the settings gear button
    const settingsButton = page.locator('button[title="Settings"]');
    await settingsButton.click();

    // Menu should show AI Settings and Keyboard Shortcuts
    await expect(page.getByText("AI Settings")).toBeVisible();
    await expect(page.getByText("Keyboard Shortcuts")).toBeVisible();
    await expect(page.getByText("Theme")).toBeVisible();

    // Close by clicking elsewhere
    await page.locator(".ProseMirror").click();
  });

  test("keyboard shortcut help dialog opens", async ({ page }) => {
    // Press Cmd+Shift+? (or Ctrl+Shift+?)
    await page.keyboard.press("Meta+Shift+?");
    await page.waitForTimeout(500);

    // The shortcuts help dialog should be visible
    await expect(page.getByText("Keyboard Shortcuts")).toBeVisible();
  });

  test("find/replace bar toggles with Cmd+F", async ({ page }) => {
    await page.keyboard.press("Meta+f");
    await page.waitForTimeout(500);

    // Find bar should be visible
    await expect(page.getByPlaceholder(/find/i)).toBeVisible();
  });

  test("sidebar toggles with Cmd+\\", async ({ page }) => {
    // Sidebar should be visible initially
    await expect(page.getByText("Outline")).toBeVisible();

    // Toggle off
    await page.keyboard.press("Meta+\\");
    await page.waitForTimeout(500);
    await expect(page.getByText("Outline")).not.toBeVisible();

    // Toggle back on
    await page.keyboard.press("Meta+\\");
    await page.waitForTimeout(500);
    await expect(page.getByText("Outline")).toBeVisible();
  });

  test("markdown headings render correctly", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();

    // Type a heading
    await editor.pressSequentially("# Heading 1", { delay: 20 });
    await editor.press("Enter");
    await editor.pressSequentially("Some paragraph text", { delay: 10 });

    // The heading should be rendered as an h1
    await expect(page.locator("h1")).toContainText("Heading 1");

    // The sidebar should now show the heading in the outline
    await expect(page.getByText("H1")).toBeVisible();
  });
});
