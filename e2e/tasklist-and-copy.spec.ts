import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Rendered mode — task list and code block", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("task list checkbox and text are on the same line", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();

    await editor.pressSequentially("/");
    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();
    await filterInput.fill("task");
    await page.keyboard.press("Enter");

    await expect(editor.locator('ul[data-type="taskList"]')).toBeVisible();
    await editor.pressSequentially("Buy milk");

    const taskItem = editor.locator('li[data-checked="false"]');
    await expect(taskItem).toBeVisible();

    const labelBox = await taskItem.locator("label").boundingBox();
    const textBox = await taskItem.locator("div > p").boundingBox();
    expect(labelBox).toBeTruthy();
    expect(textBox).toBeTruthy();
    const labelCenter = labelBox!.y + labelBox!.height / 2;
    const textCenter = textBox!.y + textBox!.height / 2;
    expect(Math.abs(labelCenter - textCenter)).toBeLessThan(2);
  });

  test("task list button on selection toolbar converts text to a task list", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.pressSequentially("Buy milk");
    await editor.locator("p").click({ clickCount: 3 });

    const taskBtn = page.locator('button[title="Task list"]');
    await expect(taskBtn).toBeVisible();
    await taskBtn.click();

    const taskItem = editor.locator('li[data-checked="false"]');
    await expect(taskItem).toContainText("Buy milk");
  });

  test("code block copy button copies code to clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    const editor = page.locator(".ProseMirror");
    await editor.click();

    await editor.pressSequentially("/");
    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();
    await filterInput.fill("code");
    await page.keyboard.press("Enter");

    const codeText = "const x = 1;";
    await editor.pressSequentially(codeText);
    await expect(page.locator("pre")).toContainText(codeText);

    const copyBtn = editor.locator(".code-block-copy-btn");
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    await expect(copyBtn).toHaveAttribute("title", "Copied");
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toBe(codeText);
  });
});
