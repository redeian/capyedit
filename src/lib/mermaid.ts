import mermaid from "mermaid";

let initialized = false;

// Exported for testing — allows tests to reset module state between runs
export function __resetMermaidInit(): void {
  initialized = false;
}

type MermaidTheme = "default" | "forest";

const themeMap: Record<string, MermaidTheme> = {
  light: "default",
  green: "forest",
};

export function initMermaid(theme: string = "light"): void {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: themeMap[theme] || "default",
    securityLevel: "loose",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  });
  initialized = true;
}

export function reinitMermaid(theme: string): void {
  initialized = false;
  initMermaid(theme);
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
  initMermaid(theme);
  try {
    const { svg } = await mermaid.render(id, source);
    return { svg, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { svg: null, error: message };
  }
}
