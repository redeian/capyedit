import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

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

    // Mock Ollama generate endpoint to return a small mermaid diagram.
    await page.route("http://localhost:11434/api/generate", async (route) => {
      const chunks = [
        JSON.stringify({ model: "test-model", response: "```mermaid\n", done: false }),
        JSON.stringify({ model: "test-model", response: "flowchart TD\n", done: false }),
        JSON.stringify({ model: "test-model", response: '    A["Start"] --> B["End"]\n', done: false }),
        JSON.stringify({ model: "test-model", response: "```\n", done: false }),
        JSON.stringify({ model: "test-model", response: "", done: true }),
      ];
      await route.fulfill({
        contentType: "application/json",
        body: chunks.join("\n") + "\n",
      });
    });

    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("Mermaid quick action inserts a mermaid diagram block", async ({ page }) => {
    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.type("login flow");

    // Select the text so the AI edit toolbar appears.
    await editor.press("ControlOrMeta+a");

    // Wait for the collapsed AI toolbar and expand the dialog.
    const aiButton = page.locator('[title="AI edit selected text"]');
    await expect(aiButton).toBeVisible();
    await aiButton.click();

    // Click the Mermaid quick action.
    await page.getByText("Mermaid", { exact: true }).click();

    // Wait for the generated mermaid source to appear in the preview.
    await expect(page.getByText("flowchart TD")).toBeVisible();

    // Insert the result at the cursor.
    await page.getByText("Insert", { exact: true }).click();

    // A mermaidBlock node should now be in the document.
    await expect(page.locator(".mermaid-block")).toBeVisible();
  });
});
