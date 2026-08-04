// Lazy-load mermaid only when first diagram is rendered
let mermaidModule: typeof import("mermaid")["default"] | null = null;
let initialized = false;

// Hidden container used for all mermaid renders so it never touches document.body
let renderContainer: HTMLDivElement | null = null;

function getRenderContainer(): HTMLDivElement {
  if (!renderContainer || !renderContainer.parentNode) {
    renderContainer = document.createElement("div");
    renderContainer.id = "mermaid-render-container";
    renderContainer.style.cssText =
      "position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;overflow:hidden;pointer-events:none;opacity:0;z-index:-1";
    document.body.appendChild(renderContainer);
  }
  return renderContainer;
}

/** Clean up any orphaned DOM elements Mermaid may have left behind. */
function cleanupOrphans(id: string): void {
  // Mermaid creates a div with id "d" + id in the container (or body if no container given)
  const orphan = document.getElementById("d" + id);
  if (orphan) orphan.remove();
  // Also clean up any iframe it may have created
  const iframe = document.getElementById("i" + id);
  if (iframe) iframe.remove();
}

async function getMermaid() {
  if (!mermaidModule) {
    const mod = await import("mermaid");
    mermaidModule = mod.default;
  }
  return mermaidModule;
}

// Exported for testing — allows tests to reset module state between runs
export function __resetMermaidInit(): void {
  initialized = false;
  mermaidModule = null;
  if (renderContainer && renderContainer.parentNode) {
    renderContainer.remove();
  }
  renderContainer = null;
}

type MermaidTheme = "default" | "forest";

const themeMap: Record<string, MermaidTheme> = {
  light: "default",
  green: "forest",
};

const DEFAULT_FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

/** Build the mermaid.initialize config for a given theme and label mode. */
function buildInitConfig(
  theme: string,
  htmlLabels: boolean,
): import("mermaid").MermaidConfig {
  return {
    startOnLoad: false,
    theme: themeMap[theme] || "default",
    securityLevel: "strict",
    fontFamily: DEFAULT_FONT,
    suppressErrorRendering: true,
    htmlLabels,
  };
}

export async function initMermaid(theme: string = "light"): Promise<void> {
  if (initialized) return;
  const mermaid = await getMermaid();
  mermaid.initialize(buildInitConfig(theme, true));
  initialized = true;
}

export async function reinitMermaid(theme: string): Promise<void> {
  initialized = false;
  await initMermaid(theme);
}

export interface MermaidRenderSuccess {
  svg: string;
  error: null;
}

export interface MermaidRenderError {
  svg: null;
  error: string;
}

export type MermaidRenderResult = MermaidRenderSuccess | MermaidRenderError;

/**
 * Render mermaid source to SVG string.
 * Returns { svg: string } on success, { error: string } on failure.
 *
 * Uses a hidden off-screen container so Mermaid never appends elements to
 * document.body. Also cleans up any orphaned DOM elements on both success
 * and error paths.
 */
export async function renderMermaid(
  id: string,
  source: string,
  theme: string = "light",
): Promise<MermaidRenderResult> {
  await initMermaid(theme);
  const mermaid = await getMermaid();
  const container = getRenderContainer();
  try {
    const { svg } = await mermaid.render(id, source, container);
    return { svg, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { svg: null, error: message };
  } finally {
    // Always clean up orphaned DOM elements Mermaid may have left behind,
    // especially on parse errors where Mermaid throws before its own cleanup.
    cleanupOrphans(id);
  }
}

/**
 * Render mermaid source to an export-safe SVG string.
 *
 * On-screen rendering uses HTML labels (`htmlLabels: true`), which produce
 * `<foreignObject>` nodes. Drawing those onto a canvas taints it and `toBlob`
 * fails with a SecurityError, so exporting them directly is impossible. This
 * re-renders the same diagram with `htmlLabels: false` (plain `<text>` labels,
 * no foreignObject), which rasterises cleanly, then restores the interactive
 * config so on-screen rendering is unchanged.
 */
export async function renderMermaidForExport(
  id: string,
  source: string,
  theme: string = "light",
): Promise<MermaidRenderResult> {
  const mermaid = await getMermaid();
  const container = getRenderContainer();

  // Switch to SVG-text labels for a canvas-safe export.
  initialized = false;
  mermaid.initialize(buildInitConfig(theme, false));
  initialized = true;

  try {
    const { svg } = await mermaid.render(id, source, container);
    return { svg, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { svg: null, error: message };
  } finally {
    cleanupOrphans(id);
    // Restore the interactive HTML-label config for on-screen rendering.
    initialized = false;
    mermaid.initialize(buildInitConfig(theme, true));
    initialized = true;
  }
}
