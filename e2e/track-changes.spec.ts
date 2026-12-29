import { test, expect, type Page } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

async function mockOllamaChatResponse(page: Page, content: string, stream = false) {
  await page.route("http://localhost:11434/api/chat", async (route) => {
    if (stream) {
      await route.fulfill({
        contentType: "application/json",
        body:
          JSON.stringify({
            model: "test-model",
            message: { role: "assistant", content },
            done: false,
          }) +
          "\n" +
          JSON.stringify({
            model: "test-model",
            message: { role: "assistant", content: "" },
            done: true,
          }) +
          "\n",
      });
    } else {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          model: "test-model",
          message: { role: "assistant", content },
          done: true,
        }),
      });
    }
  });
}

test.describe("Track Changes & AI Refine", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);

    await page.route("http://localhost:11434/api/tags", async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ models: [{ name: "test-model" }] }),
      });
    });

    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("AI Refine shows reorder widget and inline Track Changes, applies individually, and undoes cleanly", async ({
    page,
  }) => {
    await mockOllamaChatResponse(
      page,
      "[P2] Second paragraph concludes cleanly.\n\n[P1] First paragraph introduces clearly.",
      false,
    );

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.type("First paragraph introduces clearly.");
    await editor.press("Enter");
    await editor.type("Second paragraph concludes well.");

    // Open Review & Refine panel via Cmd/Ctrl+Shift+G
    await editor.press("ControlOrMeta+Shift+g");
    await expect(page.getByTestId("grammar-review-sidebar-container")).toBeVisible();

    // Switch to AI Refine tab and click Restructure
    await page.getByTestId("review-mode-refine").click();
    await page.getByTestId("refine-preset-restructure").click();

    // Both reorder widget and inline Track Changes ins span should appear in the editor
    await expect(page.getByTestId("track-reorder-widget")).toBeVisible();
    await expect(page.getByTestId("track-change-ins").first()).toContainText("cleanly");

    // Accept the inline word edit first (keep reorder pending)
    const inlineCard = page.getByTestId("grammar-card").filter({ hasText: "cleanly" });
    await inlineCard.getByTestId("grammar-card-apply-btn").click();
    await expect(editor).toContainText("Second paragraph concludes cleanly.");

    // Accept the reorder via the inline widget in the editor
    await page
      .getByTestId("track-reorder-widget")
      .getByTestId("track-widget-accept")
      .click();

    await expect
      .poll(async () => {
        const paragraphs = await editor.locator("p").allTextContents();
        return paragraphs.map((p) => p.trim());
      })
      .toEqual([
        "Second paragraph concludes cleanly.",
        "First paragraph introduces clearly.",
      ]);

    // Undo reverts the reorder cleanly
    await editor.click();
    await editor.press("ControlOrMeta+z");
    await expect
      .poll(async () => {
        const paragraphs = await editor.locator("p").allTextContents();
        return paragraphs.map((p) => p.trim());
      })
      .toEqual([
        "First paragraph introduces clearly.",
        "Second paragraph concludes cleanly.",
      ]);
  });

  test("AI Chat Review button sends rewrite into Review & Refine panel as Track Changes", async ({
    page,
  }) => {
    await mockOllamaChatResponse(page, "The system produces fewer errors.", true);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.type("The system produce many errors.");
    await editor.press("ControlOrMeta+a");

    // Open AI Sidebar via Cmd/Ctrl+J
    await editor.press("ControlOrMeta+j");
    await expect(page.getByTestId("ai-chat-sidebar-container")).toBeVisible();

    // Run Improve quick action
    await page.getByRole("button", { name: "Improve", exact: true }).click();
    const reviewBtn = page.getByTestId("ai-chat-review-changes-btn").last();
    await expect(reviewBtn).toBeVisible();
    await reviewBtn.click();

    // Review & Refine panel opens automatically with Track Changes rendered inline
    await expect(page.getByTestId("grammar-review-sidebar-container")).toBeVisible();
    await expect(page.getByTestId("track-change-ins").first()).toBeVisible();

    // Apply all edits and verify final document text
    await page.getByTestId("grammar-panel-fix-all-btn").click();
    await expect(editor).toContainText("The system produces fewer errors.");
  });

  test("selected text remains visibly highlighted when opening the AI panel", async ({
    page,
  }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.type("Target section for AI review.");
    await editor.press("Enter");
    await editor.type("Unselected trailing paragraph.");

    // Select the first paragraph text precisely
    await page.evaluate(() => {
      const p = document.querySelector(".ProseMirror p");
      if (!p || !p.firstChild) return;
      const range = document.createRange();
      range.setStart(p.firstChild, 0);
      range.setEnd(p.firstChild, p.firstChild.textContent?.length ?? 0);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });

    // Click the TitleBar AI Assistant button
    await page.locator('button[title="AI Assistant (Cmd+J)"]').click();
    const sidebar = page.getByTestId("ai-chat-sidebar-container");
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toContainText("Selection (");

    // Composer textarea receives focus while the editor keeps showing the inactive selection highlight
    const composer = sidebar.locator("textarea");
    await expect(composer).toBeFocused();
    await expect(page.getByTestId("editor-inactive-selection")).toContainText(
      "Target section for AI review.",
    );

    // Clicking back into the editor clears the synthetic inactive selection highlight
    await editor.click();
    await expect(page.getByTestId("editor-inactive-selection")).toHaveCount(0);
  });
});
