// Lazy-load mermaid only when first diagram is rendered
let mermaidModule: typeof import("mermaid")["default"] | null = null;
let initialized = false;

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
}

type MermaidTheme = "default" | "forest";

const themeMap: Record<string, MermaidTheme> = {
  light: "default",
  green: "forest",
};

export async function initMermaid(theme: string = "light"): Promise<void> {
  if (initialized) return;
  const mermaid = await getMermaid();
  mermaid.initialize({
    startOnLoad: false,
    theme: themeMap[theme] || "default",
    securityLevel: "strict",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  });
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
 */
export async function renderMermaid(
  id: string,
  source: string,
  theme: string = "light",
): Promise<MermaidRenderResult> {
  await initMermaid(theme);
  const mermaid = await getMermaid();
  try {
    const { svg } = await mermaid.render(id, source);
    return { svg, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { svg: null, error: message };
  }
}
