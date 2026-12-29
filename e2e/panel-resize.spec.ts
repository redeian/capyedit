import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("CapyEdit — resizable sidebars", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("left sidebar can be resized by dragging, persists across reload, and resets on double-click", async ({ page }) => {
    await page.keyboard.press("Meta+\\");
    const leftShell = page.getByTestId("left-sidebar-shell");
    const leftAside = leftShell.locator("aside");
    const handle = page.getByTestId("left-panel-resize-handle");

    await expect(handle).toBeVisible();
    await expect(leftShell).toHaveAttribute("data-phase", "open");

    const initialBox = await leftAside.boundingBox();
    expect(initialBox).toBeTruthy();
    const initialWidth = initialBox!.width;
    expect(Math.round(initialWidth)).toBe(244);

    const handleBox = await handle.boundingBox();
    expect(handleBox).toBeTruthy();
    const startX = handleBox!.x + handleBox!.width / 2;
    const startY = handleBox!.y + handleBox!.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 80, startY, { steps: 5 });
    await page.mouse.up();

    const resizedBox = await leftAside.boundingBox();
    expect(resizedBox).toBeTruthy();
    expect(resizedBox!.width).toBeGreaterThanOrEqual(initialWidth + 75);
    expect(resizedBox!.width).toBeLessThanOrEqual(initialWidth + 85);

    // Reload and verify width persisted in localStorage
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await page.keyboard.press("Meta+\\");
    await expect(page.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "open");

    await expect
      .poll(async () => {
        const box = await page.getByTestId("left-sidebar-shell").locator("aside").boundingBox();
        return box ? Math.round(box.width) : 0;
      })
      .toBe(Math.round(resizedBox!.width));

    // Double-click handle to reset to default 244px
    await page.getByTestId("left-panel-resize-handle").dblclick();
    await expect
      .poll(async () => {
        const box = await page.getByTestId("left-sidebar-shell").locator("aside").boundingBox();
        return box ? Math.round(box.width) : 0;
      })
      .toBe(244);
  });

  test("right AI sidebar can be resized by dragging, persists across reload, and resets on double-click", async ({ page }) => {
    await page.keyboard.press("Meta+j");
    const rightShell = page.getByTestId("right-sidebar-shell");
    const rightAside = page.getByTestId("ai-chat-sidebar-container");
    const handle = page.getByTestId("right-panel-resize-handle");

    await expect(handle).toBeVisible();
    await expect(rightShell).toHaveAttribute("data-phase", "open");

    const initialBox = await rightAside.boundingBox();
    expect(initialBox).toBeTruthy();
    const initialWidth = initialBox!.width;

    const handleBox = await handle.boundingBox();
    expect(handleBox).toBeTruthy();
    const startX = handleBox!.x + handleBox!.width / 2;
    const startY = handleBox!.y + handleBox!.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 80, startY, { steps: 5 });
    await page.mouse.up();

    const resizedBox = await rightAside.boundingBox();
    expect(resizedBox).toBeTruthy();
    expect(resizedBox!.width).toBeGreaterThanOrEqual(initialWidth + 75);
    expect(resizedBox!.width).toBeLessThanOrEqual(initialWidth + 85);

    // Reload and verify persisted width (AI panel visibility is already persisted)
    await page.reload();
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
    await expect(page.getByTestId("right-sidebar-shell")).toHaveAttribute("data-phase", "open");

    await expect
      .poll(async () => {
        const box = await page.getByTestId("ai-chat-sidebar-container").boundingBox();
        return box ? Math.round(box.width) : 0;
      })
      .toBe(Math.round(resizedBox!.width));

    // Double-click handle to reset back to default width
    await page.getByTestId("right-panel-resize-handle").dblclick();
    await expect
      .poll(async () => {
        const box = await page.getByTestId("ai-chat-sidebar-container").boundingBox();
        return box ? Math.round(box.width) : 0;
      })
      .toBe(Math.round(initialWidth));
  });

  test("main editor retains at least 320px width when both sidebars are dragged wide", async ({ page }) => {
    await page.keyboard.press("Meta+\\");
    await page.keyboard.press("Meta+j");

    await expect(page.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "open");
    await expect(page.getByTestId("right-sidebar-shell")).toHaveAttribute("data-phase", "open");

    const leftHandle = page.getByTestId("left-panel-resize-handle");
    const leftBox = await leftHandle.boundingBox();
    expect(leftBox).toBeTruthy();
    await page.mouse.move(leftBox!.x + leftBox!.width / 2, leftBox!.y + leftBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(leftBox!.x + 400, leftBox!.y + leftBox!.height / 2, { steps: 5 });
    await page.mouse.up();

    const rightHandle = page.getByTestId("right-panel-resize-handle");
    const rightBox = await rightHandle.boundingBox();
    expect(rightBox).toBeTruthy();
    await page.mouse.move(rightBox!.x + rightBox!.width / 2, rightBox!.y + rightBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(rightBox!.x - 400, rightBox!.y + rightBox!.height / 2, { steps: 5 });
    await page.mouse.up();

    const mainBox = await page.locator("main").boundingBox();
    expect(mainBox).toBeTruthy();
    expect(mainBox!.width).toBeGreaterThanOrEqual(319);
  });
});
