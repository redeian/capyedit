import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

const SAMPLE_TEX = [
  "\\documentclass{article}",
  "\\newcolumntype{Z}{>{\\RaggedRight\\arraybackslash}X}",
  "\\title{Thai TTS Evaluation}",
  "\\begin{document}",
  "\\section{Introduction}",
  "First paragraph introduces \\cite{smith2024} clearly and contains a deliberately long sentence to confirm word wrap toggling works in both live preview and source modes.",
  "",
  "Second paragraph concludes well.",
  "",
  "\\begin{equation}",
  "E = mc^2",
  "\\end{equation}",
  "",
  "\\begin{figure*}[!t]",
  "\\centering",
  "\\includegraphics[width=\\textwidth]{figures/fig1.pdf}",
  "\\caption{Architecture overview.}",
  "\\end{figure*}",
  "",
  "\\begin{table}[H]",
  "\\centering",
  "\\caption{Evaluation Metrics}",
  "\\resizebox{\\columnwidth}{!}{%",
  "\\begin{tabularx}{\\columnwidth}{@{}Zr@{}}",
  "\\toprule",
  "Model & MOS \\\\",
  "\\midrule",
  "Ours & 4.3 \\\\",
  "\\bottomrule",
  "\\end{tabularx}}",
  "\\end{table}",
  "",
  "\\section{Results}",
  "Final summary line.",
  "\\begin{thebibliography}{9}",
  "\\bibitem{smith2024} J. Smith, Neural Speech Synthesis, 2024.",
  "\\end{thebibliography}",
  "\\end{document}",
].join("\n");

// Valid 1x1 PNG byte sequence (base64 decoded inside browser mock).
const TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test.describe("LaTeX (.tex) Studio", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);

    // Override plugin-dialog & plugin-fs to open a realistic .tex manuscript.
    const override = async (route: any) => {
      const url = route.request().url();
      if (url.includes("plugin-dialog")) {
        await route.fulfill({
          contentType: "application/javascript",
          body: `
            export async function open() { return "/mock/paper/draft.tex"; }
            export async function save() { return "/mock/paper/draft.tex"; }
            export async function ask() { return true; }
            export async function confirm() { return true; }
            export async function message() { return; }
          `,
        });
      } else if (url.includes("plugin-fs")) {
        await route.fulfill({
          contentType: "application/javascript",
          body: `
            const TEX = ${JSON.stringify(SAMPLE_TEX)};
            const PNG_BYTES = Uint8Array.from(atob(${JSON.stringify(TINY_PNG_B64)}), (c) => c.charCodeAt(0));
            export async function readTextFile() { return TEX; }
            export async function readFile(path) {
              if (String(path).endsWith("figures/fig1.png")) return PNG_BYTES;
              throw new Error("File not found: " + path);
            }
            export async function writeTextFile() { return; }
            export async function writeFile() { return; }
            export async function mkdir() { return; }
            export async function exists() { return true; }
            export async function readDir() { return []; }
            export async function remove() { return; }
            export async function rename() { return; }
            export async function copyFile() { return; }
            export async function stat() { return { size: 0, isFile: true, isDir: false, isDirectory: false, mtime: null }; }
          `,
        });
      } else {
        await route.fallback();
      }
    };
    await page.route("**/node_modules/.vite/deps/@tauri-apps*", override);
    await page.route("**/node_modules/@tauri-apps/**/*.js", override);

    await page.route("http://localhost:11434/api/tags", async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ models: [{ name: "test-model" }] }),
      });
    });

    await page.route("http://localhost:11434/api/chat", async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          model: "test-model",
          message: {
            role: "assistant",
            content:
              "[P2] Second paragraph concludes cleanly.\n\n[P1] First paragraph introduces \\cite{smith2024} clearly and contains a deliberately long sentence to confirm word wrap toggling works in both live preview and source modes.\n\n[P3] Final summary line.",
          },
          done: true,
        }),
      });
    });

    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("renders live tables, resolved citations, KaTeX, PDF Preview panel, Source & Word Wrap, and Track Changes", async ({
    page,
  }) => {
    const editor = page.locator(".ProseMirror");

    // Open mocked .tex file via Cmd/Ctrl+O
    await editor.press("ControlOrMeta+o");
    await expect(editor).toContainText("\\documentclass{article}");

    // 1. Visual Live Preview: heading, KaTeX equation, live table, resolved citation [1]
    const wrapper = page.getByTestId("raw-zoom-wrapper");
    await expect(wrapper).toHaveAttribute("data-latex-live", "true");
    await expect(page.locator(".latex-live-h1").first()).toBeVisible();

    const katexBlock = page.getByTestId("latex-katex-block").first();
    await expect(katexBlock).toBeVisible();
    await katexBlock.click();
    await expect(page.locator(".latex-live-math-editing").first()).toBeVisible();

    const liveFigure = page.getByTestId("latex-live-figure").first();
    await expect(liveFigure).toBeVisible();
    await expect(liveFigure).toContainText("Figure 1: Architecture overview.");
    await expect(liveFigure.locator("img")).toHaveAttribute("src", /^blob:/);

    const liveTable = page.getByTestId("latex-live-table").first();
    await expect(liveTable).toBeVisible();
    await expect(liveTable).toContainText("Table 1: Evaluation Metrics");
    await expect(liveTable.locator("table")).toContainText("MOS");
    await expect(liveTable.locator("table")).toContainText("4.3");

    const citeChip = page.getByTestId("latex-live-cite-chip").first();
    await expect(citeChip).toHaveText("[1]");
    await expect(citeChip).toHaveAttribute("title", /Neural Speech Synthesis/);

    // Word Wrap toggle changes computed white-space in Visual Live Preview mode too
    const wrapBtn = page.getByTestId("statusbar-word-wrap-btn");
    const firstProseP = editor.locator("p").first();
    await expect(wrapper).toHaveAttribute("data-word-wrap", "true");
    await expect(firstProseP).toHaveCSS("white-space", "pre-wrap");
    await wrapBtn.click();
    await expect(wrapper).toHaveAttribute("data-word-wrap", "false");
    await expect(firstProseP).toHaveCSS("white-space", "pre");
    await wrapBtn.click();
    await expect(wrapper).toHaveAttribute("data-word-wrap", "true");
    await expect(firstProseP).toHaveCSS("white-space", "pre-wrap");

    // Clicking the live figure reveals raw \includegraphics for editing
    await liveFigure.click();
    await expect(
      page.locator(".latex-live-math-editing", { hasText: "\\includegraphics" }),
    ).toBeVisible();

    // Clicking the live table reveals raw \resizebox / \begin{tabularx} for editing
    await liveTable.click();
    await expect(
      page.locator(".latex-live-math-editing", { hasText: "\\resizebox" }),
    ).toBeVisible();

    // 2. LaTeX PDF Preview panel (no Instant mode)
    await page.getByTestId("titlebar-latex-preview-btn").click();
    await expect(page.getByTestId("latex-preview-sidebar-container")).toBeVisible();
    await expect(page.getByTestId("latex-engine-select")).toBeVisible();
    await expect(page.getByTestId("latex-compile-pdf-btn")).toBeVisible();
    await expect(page.getByTestId("latex-preview-mode-instant")).toHaveCount(0);
    await expect(page.getByTestId("latex-full-preview-sheet")).toHaveCount(0);
    await page.getByTestId("latex-preview-close-btn").click();

    // 3. Toggle to Source mode in TitleBar -> raw syntax highlighting + Word Wrap toggle
    await page.getByRole("button", { name: "Source", exact: true }).click();
    await expect(wrapper).toHaveAttribute("data-latex-live", "false");
    await expect(page.locator(".hljs-section", { hasText: "\\section{Introduction}" })).toBeVisible();

    await expect(wrapper).toHaveAttribute("data-word-wrap", "true");
    await expect(firstProseP).toHaveCSS("white-space", "pre-wrap");
    await wrapBtn.click();
    await expect(wrapper).toHaveAttribute("data-word-wrap", "false");
    await expect(firstProseP).toHaveCSS("white-space", "pre");
    await editor.click();
    await page.keyboard.press("Alt+z");
    await expect(wrapper).toHaveAttribute("data-word-wrap", "true");
    await expect(firstProseP).toHaveCSS("white-space", "pre-wrap");

    // 4. Sidebar Outline & StatusBar prose word count
    await editor.press("ControlOrMeta+\\");
    await expect(page.getByRole("button", { name: "Introduction" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Results" })).toBeVisible();
    await expect(page.getByTestId("status-bar-stats")).toContainText("words");
    await expect(page.getByTestId("statusbar-ai-assist-btn")).toBeVisible();

    // 5. Switch back to Visual and run AI Refine (Track Changes)
    await page.getByRole("button", { name: "Visual", exact: true }).click();
    await expect(wrapper).toHaveAttribute("data-latex-live", "true");

    await editor.press("ControlOrMeta+Shift+g");
    await expect(page.getByTestId("grammar-review-sidebar-container")).toBeVisible();
    await page.getByTestId("review-mode-refine").click();
    await page.getByTestId("refine-preset-restructure").click();

    await expect(page.getByTestId("track-change-ins").first()).toContainText("cleanly");
    await expect(page.getByTestId("track-reorder-widget")).toHaveCount(0);
    await expect(editor).toContainText("\\cite{smith2024}");

    await page
      .getByTestId("grammar-card")
      .filter({ hasText: "cleanly" })
      .getByTestId("grammar-card-apply-btn")
      .click();
    await expect(editor).toContainText("Second paragraph concludes cleanly.");

    await editor.click();
    await editor.press("ControlOrMeta+z");
    await expect(editor).toContainText("Second paragraph concludes well.");
  });
});
