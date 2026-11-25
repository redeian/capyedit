import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("CapyEdit — basic validation", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("app loads with Untitled document", async ({ page }) => {
    await expect(page.getByText("Untitled")).toBeVisible();
    await expect(page.locator(".ProseMirror")).toBeVisible();
    await expect(page.locator('button[title*="New file"]')).toBeVisible();
    await expect(page.locator('button[title*="Open file"]')).toBeVisible();
    await expect(page.locator('button[title*="Save"]')).toBeVisible();
  });

  test("sidebar shows Outline section", async ({ page }) => {
    await page.keyboard.press("Meta+\\");
    await expect(page.getByText("Outline")).toBeVisible();
    await expect(page.getByText("No headings yet")).toBeVisible();
  });

  test("can type in the editor", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("Hello, CapyEdit!");
    await expect(editor).toContainText("Hello, CapyEdit!");
  });

  test("Visual/Source toggle buttons exist", async ({ page }) => {
    await expect(page.getByText("Visual")).toBeVisible();
    await expect(page.getByText("Source")).toBeVisible();
  });

  test("settings menu opens and shows options", async ({ page }) => {
    await page.locator('button[title="Settings"]').click();
    await expect(page.getByRole("button", { name: /Settings\s*⌘,/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Keyboard Shortcuts/ })).toBeVisible();
    await page.locator(".ProseMirror").click();
    await expect(page.getByRole("button", { name: /Keyboard Shortcuts/ })).not.toBeVisible();
  });

  test("keyboard shortcut help dialog opens", async ({ page }) => {
    await page.locator('button[title="Settings"]').click();
    await page.getByRole("button", { name: /Keyboard Shortcuts/ }).click();
    await expect(page.getByRole("heading", { name: "Keyboard Shortcuts" })).toBeVisible();
    await expect(page.getByText("Formatting")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Keyboard Shortcuts" })).not.toBeVisible();
  });

  test("find/replace bar toggles with Cmd+F", async ({ page }) => {
    await page.keyboard.press("Meta+f");
    await page.waitForTimeout(500);
    await expect(page.getByPlaceholder(/find/i)).toBeVisible();
  });

  test("sidebar toggles with Cmd+\\", async ({ page }) => {
    await expect(page.getByText("Outline")).not.toBeVisible();
    await page.keyboard.press("Meta+\\");
    await page.waitForTimeout(500);
    await expect(page.getByText("Outline")).toBeVisible();
    await page.keyboard.press("Meta+\\");
    await page.waitForTimeout(500);
    await expect(page.getByText("Outline")).not.toBeVisible();
  });

  test("markdown headings render correctly", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.pressSequentially("# Heading 1", { delay: 20 });
    await editor.press("Enter");
    await editor.pressSequentially("Some paragraph text", { delay: 10 });
    await expect(page.locator("h1")).toContainText("Heading 1");
    // Sidebar outline should also show the heading
    await page.keyboard.press("Meta+\\");
    await expect(page.locator("nav button")).toContainText("Heading 1");
  });

  test("source mode highlights markdown syntax and fenced code blocks", async ({ page }) => {
    await page.getByText("Source").click();
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("# Heading\n\n```js\nconst x = 1;\n```");

    await expect(editor.locator(".hljs-section")).toContainText("# Heading");
    await expect(editor.locator(".hljs-keyword")).toContainText("const");
    await expect(editor.locator(".raw-md-code-line")).toHaveCount(3);
  });
});
