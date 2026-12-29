import { test, expect, type Page } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

async function mockOllamaStream(page: Page, contents: string[]) {
  const buildNdjson = (useChatShape: boolean) =>
    contents
      .map((content, idx) =>
        JSON.stringify(
          useChatShape
            ? {
                model: "test-model",
                message: { role: "assistant", content },
                done: idx === contents.length - 1 && content === "",
              }
            : {
                model: "test-model",
                response: content,
                done: idx === contents.length - 1 && content === "",
              },
        ),
      )
      .join("\n") + "\n";

  await page.route("http://localhost:11434/api/chat", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: buildNdjson(true),
    });
  });

  await page.route("http://localhost:11434/api/generate", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: buildNdjson(false),
    });
  });
}

async function openAiSidebarFromSelectionToolbar(page: Page) {
  const aiButton = page.locator('button[title="Ask AI in Sidebar"]');
  await expect(aiButton).toBeAttached();
  const box = await aiButton.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(aiButton).toBeVisible();
  await aiButton.click();
}

test.describe("AI Edit Toolbar", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);

    // Mock Ollama model list so the app connects without a running server.
    await page.route("http://localhost:11434/api/tags", async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ models: [{ name: "test-model" }] }),
      });
    });

    await mockOllamaStream(page, [
      "```mermaid\n",
      "flowchart TD\n",
      '    A["Start"] --> B["End"]\n',
      "```\n",
      "",
    ]);

    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("Mermaid quick action inserts a mermaid diagram block", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.type("login flow");

    // Select the text so the floating selection toolbar appears.
    await editor.press("ControlOrMeta+a");

    // Hover to reveal the proximity-fading toolbar and open the AI sidebar.
    await openAiSidebarFromSelectionToolbar(page);

    // Click the Mermaid quick action in the AI sidebar.
    await page.getByRole("button", { name: "Mermaid", exact: true }).click();

    // Wait for the generated mermaid source to appear in the reply.
    await expect(page.getByText("flowchart TD")).toBeVisible();

    // Insert the result at the cursor.
    await page.locator('button[title="Insert at cursor"]').last().click();

    // A mermaidBlock node should now be in the document.
    await expect(page.locator(".mermaid-block")).toBeVisible();
  });

  test("Long AI result keeps the insert buttons visible and dialog inside the viewport", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.type("a short sentence to edit");
    await editor.press("ControlOrMeta+a");

    // Override the chat/generate mocks with a long response for this test.
    const longText = "This is a very long generated response. ".repeat(80);
    await mockOllamaStream(page, [longText, ""]);

    // Open the AI sidebar from the floating selection toolbar.
    await openAiSidebarFromSelectionToolbar(page);

    // Generate with the Improve quick action.
    await page.getByRole("button", { name: "Improve", exact: true }).click();

    // The Insert button should scroll into view and remain inside the viewport.
    const insertButton = page.locator('button[title="Insert at cursor"]').last();
    await expect(insertButton).toBeVisible();

    const sidebarBox = await page.getByTestId("ai-chat-sidebar-container").boundingBox();
    const viewportHeight = await page.evaluate(() => window.innerHeight);
    expect(sidebarBox).toBeTruthy();
    expect(sidebarBox!.y + sidebarBox!.height).toBeLessThanOrEqual(viewportHeight + 1);

    await expect
      .poll(async () => {
        const box = await insertButton.boundingBox();
        return box ? box.y + box.height : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(viewportHeight + 1);
  });
});
