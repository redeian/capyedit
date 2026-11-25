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

  test("checkbox in a task item with a nested task list stays aligned with the first line", async ({
    page,
  }) => {
    // Switch to Source mode to type raw markdown with a nested task list
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("- [ ] Parent task\n    - [ ] Child task", { delay: 20 });
    await page.waitForTimeout(300);

    // Switch back to Visual (rendered) mode
    await page.getByText("Visual").click();
    await page.waitForTimeout(500);

    await expect(editor.locator('ul[data-type="taskList"]').first()).toBeVisible();

    // The outermost (parent) task item is the first <li> among top-level task lists.
    const parentItem = editor.locator('ul[data-type="taskList"]:not(ul ul) > li').first();
    await expect(parentItem).toContainText("Parent task");

    const labelBox = await parentItem.locator("> label").boundingBox();
    const firstTextBox = await parentItem.locator("> div > p").first().boundingBox();
    const itemBox = await parentItem.boundingBox();
    expect(labelBox).toBeTruthy();
    expect(firstTextBox).toBeTruthy();
    expect(itemBox).toBeTruthy();

    // The checkbox (label) vertical center must align with the first text line,
    // not with the vertical center of the whole (taller) item.
    const labelCenter = labelBox!.y + labelBox!.height / 2;
    const textCenter = firstTextBox!.y + firstTextBox!.height / 2;
    expect(Math.abs(labelCenter - textCenter)).toBeLessThan(3);

    // Sanity check: the item is actually taller than a single line (because of
    // the nested list), so this assertion is meaningful.
    const itemCenter = itemBox!.y + itemBox!.height / 2;
    expect(itemBox!.height).toBeGreaterThan(labelBox!.height * 2);
    expect(Math.abs(labelCenter - itemCenter)).toBeGreaterThan(5);
  });

  test("task list button on selection toolbar converts text to a task list", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.pressSequentially("Buy milk");
    await editor.locator("p").click({ clickCount: 3 });

    const taskBtn = page.locator('button[title="Task list"]');
    await expect(taskBtn).toBeAttached();
    const box = await taskBtn.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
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

  test("Cmd+] indents and Cmd+[ outdents a bullet list item", async ({ page }) => {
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

    // Two top-level bullet items, no nesting yet
    await expect(editor.locator("li")).toHaveCount(2);
    await expect(editor.locator("ul ul")).toHaveCount(0);

    // Put the cursor in the "Second" item and indent it
    await editor.locator("p", { hasText: "Second" }).click();
    await page.waitForTimeout(150);
    await page.keyboard.press("Meta+]");
    await page.waitForTimeout(300);

    // "Second" is now nested under "First"
    await expect(editor.locator("li")).toHaveCount(2);
    await expect(editor.locator("ul ul")).toHaveCount(1);
    await expect(editor.locator("ul ul li")).toContainText("Second");

    // Outdent it back
    await page.keyboard.press("Meta+[");
    await page.waitForTimeout(300);

    await expect(editor.locator("li")).toHaveCount(2);
    await expect(editor.locator("ul ul")).toHaveCount(0);
  });

  test("Cmd+] indents and Cmd+[ outdents a task list item", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("- [ ] First\n- [ ] Second", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByText("Visual").click();
    await page.waitForTimeout(400);

    await expect(editor.locator('li[data-checked]')).toHaveCount(2);
    await expect(editor.locator('ul[data-type="taskList"] ul[data-type="taskList"]')).toHaveCount(0);

    // Indent the "Second" task item
    await editor.locator("p", { hasText: "Second" }).click();
    await page.waitForTimeout(150);
    await page.keyboard.press("Meta+]");
    await page.waitForTimeout(300);

    await expect(editor.locator('li[data-checked]')).toHaveCount(2);
    await expect(editor.locator('ul[data-type="taskList"] ul[data-type="taskList"]')).toHaveCount(1);
    await expect(editor.locator('ul[data-type="taskList"] ul[data-type="taskList"] li')).toContainText("Second");

    // Outdent it back
    await page.keyboard.press("Meta+[");
    await page.waitForTimeout(300);

    await expect(editor.locator('li[data-checked]')).toHaveCount(2);
    await expect(editor.locator('ul[data-type="taskList"] ul[data-type="taskList"]')).toHaveCount(0);
  });
});
