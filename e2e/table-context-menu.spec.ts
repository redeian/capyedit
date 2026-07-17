import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Table context menu", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("context menu stays inside the viewport when triggered near the edge", async ({ page }) => {
    // Use a small viewport so a right-click near the bottom-right is forced
    // to go off-screen without clamping.
    await page.setViewportSize({ width: 500, height: 400 });

    const editor = page.locator(".ProseMirror");
    await editor.click();

    await editor.pressSequentially("/");
    const filterInput = page.locator('[placeholder="Filter…"]');
    await expect(filterInput).toBeVisible();
    await filterInput.fill("table");
    const tableItem = page.locator(".glass-pop").getByRole("button", { name: "Table" });
    await expect(tableItem).toBeVisible();
    await tableItem.click();

    const cells = editor.locator("th, td");
    await expect(cells).toHaveCount(9);

    // Right-click the bottom-right cell, which is near the viewport edge.
    const lastCell = cells.last();
    await lastCell.click({ button: "right" });

    const menu = page.locator('[data-testid="table-context-menu"]');
    await expect(menu).toBeVisible();

    const box = await menu.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(500);
    expect(box!.y + box!.height).toBeLessThanOrEqual(400);
  });
});
