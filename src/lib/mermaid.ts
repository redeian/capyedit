// Lazy-load mermaid only when first diagram is rendered
let mermaidModule: typeof import("mermaid")["default"] | null = null;
let initialized = false;
let initializedTheme: string | null = null;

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

/**
 * Drop the inline `width="100%"` / `height` attributes from the SVG's ROOT
 * `<svg>` element only.
 *
 * Mermaid sizes the diagram to fill its container (`width="100%"`), which
 * would otherwise overflow and cut off the diagram's edge text labels.
 * Without them the SVG uses its intrinsic size (from the viewBox) and the CSS
 * rule `max-width: 100%; height: auto` scales it down only when needed — so
 * small diagrams stay natural size and wide ones fit without clipping.
 *
 * NOTE: this must only touch the root `<svg>` tag — stripping width/height
 * from nested nodes (rects, foreignObjects, text) would collapse the diagram.
 */
function stripSvgDimensions(svg: string): string {
  return svg.replace(/<svg\b([^>]*)>/, (_match, attrs) => {
    const cleaned = attrs.replace(/\s+(width|height)="[^"]*"/g, "");
    return `<svg${cleaned}>`;
  });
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
  initializedTheme = null;
  mermaidModule = null;
  if (renderContainer && renderContainer.parentNode) {
    renderContainer.remove();
  }
  renderContainer = null;
}

type AppTheme = "light" | "dark" | "green";

/**
 * Modern, clean Apple-like palettes (light-blue nodes, neutral surfaces,
 * slate-grey connectors). Based on a professional documentation palette found
 * online — minimal, WCAG-friendly and readable, instead of Mermaid's default
 * warm beige/purple look. The `green` variant is tuned to CapyEdit's green
 * theme accent. Applied on the `base` theme via `themeVariables`.
 */
const THEME_VARIABLES: Record<AppTheme, Record<string, string>> = {
  light: {
    background: "#FFFFFF",
    primaryColor: "#EAF2FF",
    primaryTextColor: "#1F2933",
    primaryBorderColor: "#A8C7F0",
    secondaryColor: "#F5F7FA",
    secondaryTextColor: "#1F2933",
    secondaryBorderColor: "#CBD5E1",
    tertiaryColor: "#FFFFFF",
    tertiaryTextColor: "#1F2933",
    tertiaryBorderColor: "#E2E8F0",
    lineColor: "#94A3B8",
    textColor: "#1F2933",
    fontSize: "14px",
    edgeLabelBackground: "#FFFFFF",
    clusterBkg: "#F8FAFC",
    clusterBorder: "#E2E8F0",
    nodeBorder: "#A8C7F0",
    noteBkgColor: "#FEF3C7",
    noteTextColor: "#78350F",
    noteBorderColor: "#FDE68A",
  },
  dark: {
    background: "#1C1C1F",
    primaryColor: "#1E2B3C",
    primaryTextColor: "#F2F2F5",
    primaryBorderColor: "#3B82F6",
    secondaryColor: "#26262B",
    secondaryTextColor: "#E4E4E8",
    secondaryBorderColor: "#3A3A42",
    tertiaryColor: "#1F1F24",
    tertiaryTextColor: "#F2F2F5",
    tertiaryBorderColor: "#32323A",
    lineColor: "#787886",
    textColor: "#F2F2F5",
    fontSize: "14px",
    edgeLabelBackground: "#1C1C1F",
    clusterBkg: "#232328",
    clusterBorder: "#3A3A42",
    nodeBorder: "#3B82F6",
    noteBkgColor: "#332B1A",
    noteTextColor: "#FDE68A",
    noteBorderColor: "#854D0E",
  },
  green: {
    background: "#FFFFFF",
    primaryColor: "#E3F5E9",
    primaryTextColor: "#1E2B22",
    primaryBorderColor: "#8BC9A6",
    secondaryColor: "#F0F7F0",
    secondaryTextColor: "#1E2B22",
    secondaryBorderColor: "#C6E3CF",
    tertiaryColor: "#FFFFFF",
    tertiaryTextColor: "#1E2B22",
    tertiaryBorderColor: "#DCEBE1",
    lineColor: "#7FA98E",
    textColor: "#1E2B22",
    fontSize: "14px",
    edgeLabelBackground: "#FFFFFF",
    clusterBkg: "#F0F7F0",
    clusterBorder: "#DCEBE1",
    nodeBorder: "#8BC9A6",
    noteBkgColor: "#FEF3C7",
    noteTextColor: "#78350F",
    noteBorderColor: "#FDE68A",
  },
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
    theme: "base",
    themeVariables: THEME_VARIABLES[theme as AppTheme] || THEME_VARIABLES.light,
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
  initializedTheme = theme;
}

export async function reinitMermaid(theme: string): Promise<void> {
  initialized = false;
  initializedTheme = null;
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
  if (initialized && initializedTheme !== theme) {
    await reinitMermaid(theme);
  } else {
    await initMermaid(theme);
  }
  const mermaid = await getMermaid();
  const container = getRenderContainer();
  try {
    const { svg } = await mermaid.render(id, source, container);
    return { svg: stripSvgDimensions(svg), error: null };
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
  initializedTheme = theme;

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
    initializedTheme = theme;
  }
}

// ─── Rasterisation helpers (shared with the node view and exports) ───────────

/** Export resolution scale (3× for crisp, retina-grade output). */
const EXPORT_SCALE = 3;

/** Cap how long we wait for the SVG image to rasterise before failing. */
const EXPORT_TIMEOUT_MS = 4000;

/**
 * Rasterise an export-safe SVG string to a PNG blob at `scale`× resolution.
 * The SVG is parsed and cloned with explicit pixel dimensions, loaded as an
 * image, drawn onto a canvas and exported as PNG. Uses a timeout so it never
 * hangs silently.
 */
export async function svgToPngBlob(
  svgString: string,
  scale: number = EXPORT_SCALE,
): Promise<Blob> {
  const doc = new DOMParser().parseFromString(svgString, "image/svg+xml");
  const svgEl = doc.documentElement as unknown as SVGSVGElement;

  // Measure intrinsic size (prefer viewBox; fall back to a safe default).
  const vb = svgEl.viewBox?.baseVal;
  let w = vb?.width || 800;
  let h = vb?.height || 600;
  if (w <= 0) w = 800;
  if (h <= 0) h = 600;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas context");

  // Clone the SVG, set explicit pixel dimensions and drop style/max-width.
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(canvas.width));
  clone.setAttribute("height", String(canvas.height));
  clone.removeAttribute("style");
  const outStr = new XMLSerializer().serializeToString(clone);

  const svgBlob = new Blob([outStr], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      const timer = setTimeout(
        () => reject(new Error("Timed out rasterising the diagram")),
        EXPORT_TIMEOUT_MS,
      );
      i.onload = () => {
        clearTimeout(timer);
        resolve(i);
      };
      i.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Failed to load the rendered diagram"));
      };
      i.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }

  // White background for a clean, paste-ready image.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob returned null"))),
      "image/png",
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Render mermaid source to a PNG data URL (for embedding in exports).
 * Returns null if rendering fails.
 */
export async function renderMermaidToDataUrl(
  source: string,
  theme: string = "light",
): Promise<string | null> {
  if (!source.trim()) return null;
  const id = `mermaid-export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const result = await renderMermaidForExport(id, source, theme);
  if (!result.svg) return null;
  try {
    const blob = await svgToPngBlob(result.svg);
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}
