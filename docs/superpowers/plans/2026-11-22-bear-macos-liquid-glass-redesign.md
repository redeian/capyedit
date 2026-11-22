# Bear + macOS Native Liquid Glass UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign CapyEdit's workspace shell, theme system, editor canvas, sidebars, popovers, and settings into a cohesive Bear-inspired + macOS Tahoe Liquid Glass desktop experience with native macOS overlay titlebar chrome and Light, Dark, and upgraded Sage Green themes.

**Architecture:** Tauri's public macOS APIs (`TitleBarStyle::Overlay`, `hidden_title`, `traffic_light_position`) unify the OS window chrome with our 52px draggable `TitleBar`. A three-tier CSS token system in `src/index.css` separates the monochrome window backdrop (`--bg-chrome`), translucent Liquid Glass navigation/controls (`.liquid-glass-capsule`, `.liquid-glass-panel`, `.glass-pop`), and a rock-solid elevated paper writing sheet (`.editor-sheet` with a centered 740px Bear typography column).

**Tech Stack:** Tauri v2 (Rust + `@tauri-apps/api` v2.11), React 19, TypeScript 6, Tailwind CSS v4, TipTap / ProseMirror, Mermaid, Vitest + React Testing Library.

## Global Constraints

- Design spec: `docs/superpowers/specs/2026-11-22-bear-macos-liquid-glass-redesign-design.md`.
- Do NOT enable `macos-private-api` in `Cargo.toml` or `tauri.conf.json`; use public macOS Tauri APIs only.
- Preserve **Skyrim Zen Mode** (`.zen-mode-layout`, `SkyrimCompass`, `SkyrimFiligreeCorner`, Zen HUD, `AIEditToolbar` when `isZenMode={true}`) and **Present Mode** visuals completely unchanged (only widen `PresentModeProps["theme"]` to include `"dark"`).
- Preserve `document.documentElement.className` strictly as `"theme-light"`, `"theme-dark"`, or `"theme-green"`; store macOS Tauri runtime detection in `document.documentElement.dataset.platform = "macos-tauri"`.
- Preserve test-contract classes & selectors:
  - `TitleBar`: active `Visual`/`Source` button MUST include class `bg-surface`; dirty indicator MUST render `"●"`; keep all existing `title` attributes (`"New file (Cmd+N)"`, `"Open file (Cmd+O)"`, `"Save (Cmd+S)"`, `"Export"`, `"Toggle outline (Cmd+\\)"`, `"Present (Cmd+Shift+P)"`, `"Zen mode"`, `"AI Assistant (Cmd+J)"`, `"Settings"`).
  - `App.tsx`: `ai-chat-sidebar-container` MUST be `<aside>` and include classes `w-80` and `border-l`.
  - `useWysiwygEditor`: `.ProseMirror` in WYSIWYG mode MUST NOT include class `font-mono`.
  - `StatusBar`: keep all `data-testid`s (`status-bar`, `status-bar-stats`, `zoom-out-btn`, `zoom-slider`, `zoom-in-btn`, `zoom-reset-btn`) and `aria-label`s.

---

### Task 1: Native macOS Overlay Window & Platform Detection

**Files:**
- Modify: `src-tauri/src/lib.rs:25-63`
- Modify: `src-tauri/capabilities/default.json:8-15`
- Modify: `src/main.tsx:1-10`
- Modify: `src/App.tsx:1-10,747-764`

**Interfaces:**
- Produces:
  - Native macOS overlay windows with `TitleBarStyle::Overlay`, `hidden_title(true)`, `traffic_light_position(16, 20)` for initial, file-open, and `Cmd+N` windows.
  - `document.documentElement.dataset.platform === "macos-tauri"` when running in Tauri on macOS.
  - Tauri capability permissions `"core:window:allow-start-dragging"` and `"core:window:allow-set-theme"`.

- [ ] **Step 1: Update Tauri capabilities for window dragging & theme sync**

In `src-tauri/capabilities/default.json`, add `"core:window:allow-start-dragging"` and `"core:window:allow-set-theme"` right after `"core:window:allow-set-title"`:

```json
    "core:window:allow-set-title",
    "core:window:allow-start-dragging",
    "core:window:allow-set-theme",
```

- [ ] **Step 2: Configure macOS overlay titlebar in Rust window builders**

In `src-tauri/src/lib.rs`, import `LogicalPosition` and `TitleBarStyle` on macOS and extract a shared window-builder helper used by `create_blank_window` and `open_file`:

```rust
use tauri::{Emitter, EventTarget, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, menu::{MenuBuilder, SubmenuBuilder, MenuItemBuilder}};
#[cfg(target_os = "macos")]
use tauri::{LogicalPosition, TitleBarStyle};
```

Replace `create_blank_window` and `open_file` window creation with a shared helper:

```rust
fn build_editor_window(handle: &tauri::AppHandle, label: &str, url: WebviewUrl) {
  let builder = WebviewWindowBuilder::new(handle, label, url)
    .title("CapyEdit")
    .inner_size(1000.0, 700.0)
    .min_inner_size(600.0, 400.0)
    .resizable(true);

  #[cfg(target_os = "macos")]
  let builder = builder
    .title_bar_style(TitleBarStyle::Overlay)
    .hidden_title(true)
    .traffic_light_position(LogicalPosition::new(16.0, 20.0));

  let _ = builder.build();
}

/// Create the default blank editor window (when no file is being opened).
fn create_blank_window(handle: &tauri::AppHandle) {
  build_editor_window(handle, "main", WebviewUrl::App("index.html".into()));
}

/// Open a file in the editor. The first file claims the "main" window label.
/// Subsequent files each get their own window with a unique label.
fn open_file(handle: &tauri::AppHandle, path: String) {
  let encoded = url_encode(&path);
  let url = format!("index.html?file={}", encoded);

  // Try to claim the main window label for the first file.
  if !MAIN_WINDOW_CLAIMED.swap(true, Ordering::SeqCst) {
    build_editor_window(handle, "main", WebviewUrl::App(url.into()));
    return;
  }

  // Create a new window for additional files.
  let counter = WINDOW_COUNTER.fetch_add(1, Ordering::SeqCst);
  let label = format!("editor-{}", counter);

  build_editor_window(handle, &label, WebviewUrl::App(url.into()));
}
```

- [ ] **Step 3: Match overlay options on JS-created new windows (`Cmd+N`) and tag macOS Tauri runtime**

In `src/main.tsx`, detect macOS Tauri before render (using `data-platform` attribute so `documentElement.className` stays untouched):

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

if (
  typeof window !== "undefined" &&
  "__TAURI_INTERNALS__" in window &&
  /Mac/i.test(navigator.platform || navigator.userAgent)
) {
  document.documentElement.dataset.platform = "macos-tauri";
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

In `src/App.tsx`, import `LogicalPosition` from `"@tauri-apps/api/dpi"` and update `handleNewFile`:

```tsx
import { LogicalPosition } from "@tauri-apps/api/dpi";
```

```tsx
  const handleNewFile = useCallback(async () => {
    const label = `editor-${Date.now()}`;
    try {
      await new WebviewWindow(label, {
        url: "/?blank=true",
        title: "CapyEdit",
        width: 1000,
        height: 700,
        minWidth: 600,
        minHeight: 400,
        resizable: true,
        titleBarStyle: "overlay",
        hiddenTitle: true,
        trafficLightPosition: new LogicalPosition(16, 20),
      });
    } catch (err) {
      setNotification({ message: `Failed to open new window: ${err}`, kind: "error" });
    }
  }, []);
```

- [ ] **Step 4: Verify Rust check, TS build, and unit tests**

Run:
```bash
(cd src-tauri && cargo check) && npm run build && npm run test:unit
```
Expected: Rust `cargo check` exits 0, `tsc -b && vite build` exits 0, all Vitest tests pass.

- [ ] **Step 5: Commit Task 1**

```bash
git add src-tauri/src/lib.rs src-tauri/capabilities/default.json src/main.tsx src/App.tsx
git commit -m "feat(macos): enable unified overlay titlebar and traffic light positioning"
```

---

### Task 2: 3-Theme System (`light` / `dark` / `green`), Native Theme Sync & Dark Mermaid Palette

**Files:**
- Modify: `src/test/setup.ts:30-40`
- Modify: `src/hooks/useTheme.ts:1-25`
- Modify: `src/hooks/useTheme.test.ts:1-63`
- Modify: `src/components/ThemeToggle.tsx:1-19`
- Modify: `src/components/ThemeToggle.test.tsx:1-28`
- Modify: `src/components/PresentMode.tsx:8-16`
- Modify: `src/lib/mermaid.ts:40-195`
- Modify: `src/lib/mermaid.test.ts:17-95`
- Modify: `src/components/MermaidNodeView.tsx:25-68,209-364`

**Interfaces:**
- Produces:
  - `export type Theme = "light" | "dark" | "green"` from `src/hooks/useTheme.ts`.
  - `useTheme(): { theme: Theme; setTheme: (t: Theme) => void; toggleTheme: () => void }`.
  - `ThemeToggle` accepting `theme: Theme`.
  - `PresentMode` accepting `theme: Theme`.
  - `src/lib/mermaid.ts` supporting `"dark"` in `THEME_VARIABLES` and auto-reinitializing in `renderMermaid` when theme changes (while keeping `initMermaid` idempotent).

- [ ] **Step 1: Add `setTheme` to the Tauri window mock in `src/test/setup.ts` and update tests first (TDD)**

In `src/test/setup.ts`, add `setTheme: vi.fn().mockResolvedValue(undefined),` inside the `getCurrentWebviewWindow` mock object.

Update `src/hooks/useTheme.test.ts`:

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTheme } from "./useTheme";

describe("useTheme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
  });

  it("defaults to light theme", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("applies theme class to document element", () => {
    renderHook(() => useTheme());
    expect(document.documentElement.className).toBe("theme-light");
  });

  it("persists theme in localStorage", () => {
    renderHook(() => useTheme());
    expect(localStorage.getItem("capyedit-theme")).toBe("light");
  });

  it("cycles light -> dark -> green -> light via toggleTheme", () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.className).toBe("theme-dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(localStorage.getItem("capyedit-theme")).toBe("dark");

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe("green");
    expect(document.documentElement.className).toBe("theme-green");
    expect(document.documentElement.style.colorScheme).toBe("light");

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe("light");
    expect(document.documentElement.className).toBe("theme-light");
  });

  it("sets a specific theme directly via setTheme", () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.setTheme("dark"));
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.className).toBe("theme-dark");

    act(() => result.current.setTheme("green"));
    expect(result.current.theme).toBe("green");
    expect(document.documentElement.className).toBe("theme-green");
  });

  it("restores dark and green themes from localStorage on init", () => {
    localStorage.setItem("capyedit-theme", "dark");
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });
});
```

Update `src/components/ThemeToggle.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  it("offers switch to dark when theme is light", () => {
    render(<ThemeToggle theme="light" onToggle={vi.fn()} />);
    expect(screen.getByTitle("Switch to dark theme")).toBeInTheDocument();
  });

  it("offers switch to green when theme is dark", () => {
    render(<ThemeToggle theme="dark" onToggle={vi.fn()} />);
    expect(screen.getByTitle("Switch to green theme")).toBeInTheDocument();
  });

  it("offers switch to light when theme is green", () => {
    render(<ThemeToggle theme="green" onToggle={vi.fn()} />);
    expect(screen.getByTitle("Switch to light theme")).toBeInTheDocument();
  });

  it("calls onToggle when clicked", async () => {
    const onToggle = vi.fn();
    render(<ThemeToggle theme="light" onToggle={onToggle} />);
    await userEvent.click(screen.getByRole("button"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
```

In `src/lib/mermaid.test.ts`, add a test under `initMermaid` for the `dark` theme:

```ts
    it("initializes mermaid with dark theme", async () => {
      await initMermaid("dark");
      expect(mockInitialize).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: "base",
          themeVariables: expect.objectContaining({
            background: "#1C1C1F",
            primaryColor: "#1E2B3C",
            textColor: "#F2F2F5",
          }),
        }),
      );
    });
```

- [ ] **Step 2: Run the updated tests to confirm failure**

Run:
```bash
npx vitest run src/hooks/useTheme.test.ts src/components/ThemeToggle.test.tsx src/lib/mermaid.test.ts
```
Expected: FAIL on `useTheme` (`setTheme` missing / cycle order), `ThemeToggle` (title mismatch), and `mermaid` (`dark` palette missing).

- [ ] **Step 3: Implement `useTheme.ts`, `ThemeToggle.tsx`, `PresentMode.tsx`, `mermaid.ts`, and `MermaidNodeView.tsx`**

Replace `src/hooks/useTheme.ts`:

```ts
import { useState, useEffect, useCallback } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export type Theme = "light" | "dark" | "green";

const STORAGE_KEY = "capyedit-theme";
const THEME_CYCLE: Theme[] = ["light", "dark", "green"];

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (saved === "light" || saved === "dark" || saved === "green") {
        return saved;
      }
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.className = `theme-${theme}`;
    document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light";
    localStorage.setItem(STORAGE_KEY, theme);

    try {
      const win = getCurrentWebviewWindow();
      win?.setTheme?.(theme === "dark" ? "dark" : "light")?.catch?.(() => {});
    } catch {
      // Ignore outside Tauri runtime
    }
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = THEME_CYCLE.indexOf(prev);
      return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    });
  }, []);

  return { theme, setTheme, toggleTheme };
}
```

Replace `src/components/ThemeToggle.tsx`:

```tsx
import { memo } from "react";
import { Sun, Moon, Leaf } from "lucide-react";
import type { Theme } from "../hooks/useTheme";

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
}

const NEXT_THEME: Record<Theme, Theme> = {
  light: "dark",
  dark: "green",
  green: "light",
};

export const ThemeToggle = memo(function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const next = NEXT_THEME[theme];
  return (
    <button
      onClick={onToggle}
      className="p-2 rounded-lg hover:bg-hover-bg transition-colors active:scale-[0.97]"
      title={`Switch to ${next} theme`}
    >
      {theme === "light" ? <Moon size={16} /> : theme === "dark" ? <Leaf size={16} /> : <Sun size={16} />}
    </button>
  );
});
```

In `src/components/PresentMode.tsx`, update `theme` prop type:
```tsx
import type { Theme } from "../hooks/useTheme";
// ...
  theme: Theme;
```

In `src/lib/mermaid.ts`:
- Widen `type AppTheme = "light" | "dark" | "green";`
- Track `let initializedTheme: string | null = null;` (reset to `null` in `__resetMermaidInit` and `reinitMermaid`).
- Add `dark` palette to `THEME_VARIABLES`:
```ts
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
```
- In `initMermaid(theme = "light")`, store `initializedTheme = theme;` after `mermaid.initialize(...)`.
- In `renderMermaid(id, source, theme = "light")`, check `if (initialized && initializedTheme !== theme) { await reinitMermaid(theme); } else { await initMermaid(theme); }`.

In `src/components/MermaidNodeView.tsx`:
- Update `getTheme`:
```ts
  const getTheme = useCallback(() => {
    const cl = document.documentElement.classList;
    if (cl.contains("theme-dark")) return "dark";
    if (cl.contains("theme-green")) return "green";
    return "light";
  }, []);
```
- Replace hardcoded `bg-black/[0.05] hover:bg-black/10` and `bg-red-50 border-red-200` with semantic `bg-hover-bg hover:bg-active-bg` and `bg-red-500/10 border-red-500/25` so Dark Mode renders cleanly.

- [ ] **Step 4: Run tests to verify they pass**

Run:
```bash
npx vitest run src/hooks/useTheme.test.ts src/components/ThemeToggle.test.tsx src/lib/mermaid.test.ts src/components/MermaidNodeView.test.tsx src/components/PresentMode.test.tsx
```
Expected: All pass.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/test/setup.ts src/hooks/useTheme.ts src/hooks/useTheme.test.ts src/components/ThemeToggle.tsx src/components/ThemeToggle.test.tsx src/components/PresentMode.tsx src/lib/mermaid.ts src/lib/mermaid.test.ts src/components/MermaidNodeView.tsx
git commit -m "feat(theme): add Dark Mode, native theme sync, and dark Mermaid palette"
```

---

### Task 3: Liquid Glass Design Tokens, Materials & Bear Editorial Typography (`src/index.css`)

**Files:**
- Modify: `src/index.css:1-624,989-1138,1534-1666` (LEAVE lines 625-988 Present Mode and lines 1139-1533 Skyrim Zen Mode untouched!)

**Interfaces:**
- Produces Tailwind utility colors (`bg-bg-chrome`, `bg-surface-subtle`, `bg-hover-bg`, `bg-active-bg`, `bg-accent-soft`, `text-text-secondary`, `border-border-strong`) and CSS material classes (`.liquid-glass-capsule`, `.liquid-glass-panel`, `.editor-sheet`, `.macos-traffic-inset`, `.bear-prose`, `.macos-range`, upgraded `.glass-pop*`).

- [ ] **Step 1: Update `@theme`, Light/Dark/Green tokens, and Liquid Glass utility classes in `src/index.css`**

Update lines 4–51 (`@theme`, `:root / .theme-light`, `.theme-dark`, `.theme-green`, `body`):

```css
@theme {
  --color-bg-chrome: var(--bg-chrome);
  --color-bg-primary: var(--bg-primary);
  --color-bg-editor: var(--bg-editor);
  --color-bg-sidebar: var(--bg-sidebar);
  --color-text-primary: var(--text-primary);
  --color-text-secondary: var(--text-secondary);
  --color-text-muted: var(--text-muted);
  --color-accent: var(--accent);
  --color-accent-soft: var(--accent-soft);
  --color-border: var(--border);
  --color-border-strong: var(--border-strong);
  --color-surface: var(--surface);
  --color-surface-subtle: var(--surface-subtle);
  --color-hover-bg: var(--hover-bg);
  --color-active-bg: var(--active-bg);
  --color-hermes: var(--hermes);
}

/* Light theme (default) — macOS Monochrome + System Blue */
:root,
.theme-light {
  --bg-chrome: #ECEEF1;
  --bg-primary: #F5F6F8;
  --bg-editor: #FFFFFF;
  --bg-sidebar: rgba(255, 255, 255, 0.78);
  --surface: #FFFFFF;
  --surface-subtle: #F2F4F7;
  --text-primary: #1D1D1F;
  --text-secondary: #48484D;
  --text-muted: #6E6E73;
  --accent: #007AFF;
  --accent-soft: rgba(0, 122, 255, 0.12);
  --border: rgba(15, 23, 42, 0.09);
  --border-strong: rgba(15, 23, 42, 0.15);
  --hover-bg: rgba(15, 23, 42, 0.045);
  --active-bg: rgba(15, 23, 42, 0.085);
  --hermes: #7C3AED;
  --glass-bg: rgba(255, 255, 255, 0.78);
  --glass-bg-strong: rgba(255, 255, 255, 0.88);
  --glass-border: rgba(15, 23, 42, 0.10);
  --glass-specular: rgba(255, 255, 255, 0.90);
  --glass-shadow: 0 2px 6px rgba(15, 23, 42, 0.05), 0 12px 32px rgba(15, 23, 42, 0.08);
  --glass-capsule-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 4px 12px rgba(15, 23, 42, 0.04);
  --sheet-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.04);
  --selection-bg: rgba(0, 122, 255, 0.20);
  --scrollbar-thumb: rgba(15, 23, 42, 0.16);
  --scrollbar-thumb-hover: rgba(15, 23, 42, 0.30);
}

/* Dark theme — Obsidian Graphite + macOS Dark System Blue */
.theme-dark {
  --bg-chrome: #141416;
  --bg-primary: #1C1C1F;
  --bg-editor: #1C1C1F;
  --bg-sidebar: rgba(36, 36, 40, 0.76);
  --surface: #28282D;
  --surface-subtle: #232327;
  --text-primary: #F2F2F5;
  --text-secondary: #C7C7CE;
  --text-muted: #92929A;
  --accent: #0A84FF;
  --accent-soft: rgba(10, 132, 255, 0.20);
  --border: rgba(255, 255, 255, 0.10);
  --border-strong: rgba(255, 255, 255, 0.17);
  --hover-bg: rgba(255, 255, 255, 0.07);
  --active-bg: rgba(255, 255, 255, 0.12);
  --hermes: #A78BFA;
  --glass-bg: rgba(36, 36, 40, 0.76);
  --glass-bg-strong: rgba(34, 34, 38, 0.90);
  --glass-border: rgba(255, 255, 255, 0.11);
  --glass-specular: rgba(255, 255, 255, 0.09);
  --glass-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), 0 18px 42px rgba(0, 0, 0, 0.45);
  --glass-capsule-shadow: 0 1px 2px rgba(0, 0, 0, 0.30), 0 4px 12px rgba(0, 0, 0, 0.20);
  --sheet-shadow: 0 1px 3px rgba(0, 0, 0, 0.30), 0 8px 24px rgba(0, 0, 0, 0.25);
  --selection-bg: rgba(10, 132, 255, 0.30);
  --scrollbar-thumb: rgba(255, 255, 255, 0.16);
  --scrollbar-thumb-hover: rgba(255, 255, 255, 0.28);
}

/* Sage Green theme — Botanical Architectural Glass */
.theme-green {
  --bg-chrome: #E4EDE5;
  --bg-primary: #EDF4EE;
  --bg-editor: #F7FBF7;
  --bg-sidebar: rgba(247, 252, 247, 0.80);
  --surface: #FFFFFF;
  --surface-subtle: #EAF2EB;
  --text-primary: #1B2A1E;
  --text-secondary: #394D3E;
  --text-muted: #536857;
  --accent: #2D8A4E;
  --accent-soft: rgba(45, 138, 78, 0.13);
  --border: rgba(27, 42, 30, 0.11);
  --border-strong: rgba(27, 42, 30, 0.18);
  --hover-bg: rgba(27, 42, 30, 0.055);
  --active-bg: rgba(27, 42, 30, 0.095);
  --hermes: #7C3AED;
  --glass-bg: rgba(247, 252, 247, 0.80);
  --glass-bg-strong: rgba(247, 252, 247, 0.90);
  --glass-border: rgba(27, 42, 30, 0.11);
  --glass-specular: rgba(255, 255, 255, 0.88);
  --glass-shadow: 0 2px 6px rgba(27, 42, 30, 0.06), 0 12px 32px rgba(27, 42, 30, 0.09);
  --glass-capsule-shadow: 0 1px 2px rgba(27, 42, 30, 0.06), 0 4px 12px rgba(27, 42, 30, 0.04);
  --sheet-shadow: 0 1px 3px rgba(27, 42, 30, 0.04), 0 4px 16px rgba(27, 42, 30, 0.04);
  --selection-bg: rgba(45, 138, 78, 0.22);
  --scrollbar-thumb: rgba(27, 42, 30, 0.18);
  --scrollbar-thumb-hover: rgba(27, 42, 30, 0.32);
}

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
  background-color: var(--bg-chrome);
  color: var(--text-primary);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  font-synthesis: none;
}

/* macOS traffic-light clearance only when running inside native macOS Tauri */
[data-platform="macos-tauri"] .macos-traffic-inset {
  padding-left: 82px;
}

/* Slim native macOS scrollbars (outside Skyrim Zen Mode) */
:not(.zen-mode-layout) *::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}
:not(.zen-mode-layout) *::-webkit-scrollbar-track {
  background: transparent;
}
:not(.zen-mode-layout) *::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb);
  border-radius: 9999px;
}
:not(.zen-mode-layout) *::-webkit-scrollbar-thumb:hover {
  background: var(--scrollbar-thumb-hover);
}
```

- [ ] **Step 2: Add Liquid Glass material classes & `.macos-range` slider styles**

In `src/index.css`, add `.liquid-glass-capsule`, `.liquid-glass-panel`, `.editor-sheet`, `.macos-range`, and upgrade `.glass-pop` / `.glass-pop-faint` / `.glass-pop-item` / `.glass-pop-close` / `.glass-pop-toolbtn` / `.glass-pop-input` to use `--glass-bg-strong`, `--glass-border`, `--glass-specular`, `--glass-shadow`, and `--hover-bg`:

```css
.liquid-glass-capsule {
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 var(--glass-specular), var(--glass-capsule-shadow);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
}

.liquid-glass-panel {
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 var(--glass-specular), var(--glass-shadow);
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
}

.editor-sheet {
  background: var(--bg-editor);
  border: 1px solid var(--border);
  box-shadow: var(--sheet-shadow);
}

.glass-pop {
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 var(--glass-specular), var(--glass-shadow);
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
}

.glass-pop-faint {
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 var(--glass-specular), var(--glass-capsule-shadow);
  backdrop-filter: blur(18px) saturate(170%);
  -webkit-backdrop-filter: blur(18px) saturate(170%);
}

.glass-pop-item:hover,
.glass-pop-close:hover,
.glass-pop-toolbtn:hover {
  background: var(--hover-bg);
}

/* Native macOS slim slider */
.macos-range {
  -webkit-appearance: none;
  appearance: none;
  height: 3px;
  border-radius: 9999px;
  background: var(--border-strong);
  outline: none;
  cursor: pointer;
}
.macos-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 11px;
  height: 11px;
  border-radius: 9999px;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
  transition: transform 0.12s ease, border-color 0.12s ease;
}
.macos-range::-webkit-slider-thumb:hover {
  transform: scale(1.12);
  border-color: var(--accent);
}
```

- [ ] **Step 3: Upgrade Bear Editorial Prose Typography, Checkboxes, Blockquotes, Code Blocks, Tables & Dark `hljs` tokens**

Update the `.ProseMirror` block styles in `src/index.css` (lines 63–239 and 521–590):
- Typography scale for `.ProseMirror h1..h6`, `p` (`font-size: 0.96875rem; line-height: 1.75; color: var(--text-primary)`), `h1` (`2rem`, `700`, `-0.03em`), `h2` (`1.45rem`, `650`, `-0.02em`), `h3` (`1.18rem`, `600`, `-0.015em`).
- Bear margin heading cues on `.bear-prose h1`, `h2`, `h3` (hidden in `.zen-mode-layout` and below `min-width: 760px`):
```css
.bear-prose h1,
.bear-prose h2,
.bear-prose h3 {
  position: relative;
}

@media (min-width: 760px) {
  :not(.zen-mode-layout) .bear-prose h1::before,
  :not(.zen-mode-layout) .bear-prose h2::before,
  :not(.zen-mode-layout) .bear-prose h3::before {
    position: absolute;
    left: -2.15rem;
    top: 50%;
    transform: translateY(-48%);
    font-family: "SF Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--text-muted);
    opacity: 0.32;
    pointer-events: none;
    user-select: none;
    transition: opacity 0.15s ease, color 0.15s ease;
  }
  :not(.zen-mode-layout) .bear-prose h1::before { content: "H1"; }
  :not(.zen-mode-layout) .bear-prose h2::before { content: "H2"; }
  :not(.zen-mode-layout) .bear-prose h3::before { content: "H3"; }
  :not(.zen-mode-layout) .bear-prose h1:hover::before,
  :not(.zen-mode-layout) .bear-prose h2:hover::before,
  :not(.zen-mode-layout) .bear-prose h3:hover::before {
    opacity: 0.8;
    color: var(--accent);
  }
}
```
- Custom rounded macOS checkboxes for `.ProseMirror ul[data-type="taskList"] > li[data-checked] > label > input[type="checkbox"]`:
```css
.ProseMirror ul[data-type="taskList"] > li[data-checked] > label > input[type="checkbox"] {
  -webkit-appearance: none;
  appearance: none;
  width: 1.05rem;
  height: 1.05rem;
  margin: 0;
  border-radius: 5px;
  border: 1.5px solid var(--border-strong);
  background: var(--bg-editor);
  cursor: pointer;
  display: inline-grid;
  place-content: center;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.ProseMirror ul[data-type="taskList"] > li[data-checked] > label > input[type="checkbox"]:hover {
  border-color: var(--accent);
}
.ProseMirror ul[data-type="taskList"] > li[data-checked] > label > input[type="checkbox"]:checked {
  background-color: var(--accent);
  border-color: var(--accent);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='white' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.5 6.3 5 8.8 9.5 3.4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: center;
  background-size: 11px 11px;
}
```
- Bear-style blockquotes (`border-left: 3px solid var(--accent); background: var(--surface-subtle); border-radius: 0 10px 10px 0; padding: 0.6rem 1rem; color: var(--text-secondary);`), crisp inline code (`background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 6px; padding: 0.1rem 0.38rem;`), obsidian code block card (`#141519`, `border-radius: 12px`, `border: 1px solid rgba(255,255,255,0.08)`), rounded tables (`border-collapse: separate; border-spacing: 0; border-radius: 10px; border: 1px solid var(--border)`), `::selection { background: var(--selection-bg); }`, and `.theme-dark` `highlight.js` colors for `SourceCodeEditor` plus `.theme-dark .chat-markdown` tokens.

- [ ] **Step 4: Verify build and tests**

Run:
```bash
npm run build && npm run test:unit
```
Expected: Build and all tests pass.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/index.css
git commit -m "style: add macOS Liquid Glass material tokens, Dark Mode, and Bear typography"
```

---

### Task 4: Unified 52px macOS `TitleBar`, Floating Liquid Glass `Sidebar` & Workspace Shell (`App.tsx`)

**Files:**
- Modify: `src/components/TitleBar.tsx:1-270`
- Modify: `src/components/TitleBar.test.tsx:1-224`
- Modify: `src/components/Sidebar.tsx:1-213`
- Modify: `src/components/Sidebar.test.tsx:1-59`
- Modify: `src/App.tsx:48-55,980-1505`

**Interfaces:**
- Consumes: `Theme` from `src/hooks/useTheme.ts`, `.liquid-glass-capsule`, `.liquid-glass-panel`, `.editor-sheet`, `.macos-traffic-inset`.
- Produces:
  - `TitleBarProps` gains optional `theme?: Theme` and `onSelectTheme?: (t: Theme) => void`.
  - `SidebarProps` gains optional `currentFilePath?: string | null`.

- [ ] **Step 1: Add failing unit tests for TitleBar quick theme switcher and Sidebar active-file highlight (TDD)**

In `src/components/TitleBar.test.tsx`, add inside `describe("settings menu", ...)`:

```tsx
    it("switches theme via quick theme buttons in settings menu", async () => {
      const onSelectTheme = vi.fn();
      render(<TitleBar {...defaultProps} theme="light" onSelectTheme={onSelectTheme} />);
      await userEvent.click(screen.getByTitle("Settings"));
      await userEvent.click(screen.getByRole("button", { name: "Dark" }));
      expect(onSelectTheme).toHaveBeenCalledWith("dark");
    });
```

In `src/components/Sidebar.test.tsx`, add:

```tsx
  it("highlights the currently open file in recent files", () => {
    render(
      <Sidebar
        {...baseProps}
        recentFiles={makeFiles(3)}
        currentFilePath="/path/file-1.md"
      />,
    );
    const activeRow = screen.getByTitle("/path/file-1.md");
    expect(activeRow.className).toContain("bg-accent-soft");
  });
```

- [ ] **Step 2: Run tests to verify new assertions fail**

Run:
```bash
npx vitest run src/components/TitleBar.test.tsx src/components/Sidebar.test.tsx
```
Expected: FAIL (missing `Dark` theme button in TitleBar menu and missing `bg-accent-soft` highlight on Sidebar row).

- [ ] **Step 3: Implement redesigned `TitleBar.tsx`, `Sidebar.tsx`, and workspace layout in `App.tsx`**

In `src/components/TitleBar.tsx`:
- Import `Sun, Moon, Leaf` from `lucide-react` and `type { Theme }` from `../hooks/useTheme`.
- Add optional `theme?: Theme` and `onSelectTheme?: (theme: Theme) => void` to `TitleBarProps`.
- Render a `h-[52px]` draggable bar (`data-tauri-drag-region`) on `bg-bg-chrome`:
  - Left side (`.macos-traffic-inset flex items-center gap-2 shrink-0`):
    - **Capsule 1** (`.liquid-glass-capsule h-8 rounded-full px-1 flex items-center gap-0.5`): Sidebar toggle (`bg-accent-soft text-accent` when `sidebarVisible`), subtle divider `w-px h-3.5 bg-border mx-0.5`, New, Open, Save, Export dropdown (with `.glass-pop rounded-2xl` menu).
    - **Capsule 2** (`.liquid-glass-capsule h-8 rounded-full px-1 flex items-center gap-0.5`): Present, Zen Mode.
  - Center (`flex-1 flex items-center justify-center min-w-0 px-3` with `data-tauri-drag-region`):
    - Subtle `FileText` (`13px`, `text-text-muted/70`), crisp filename (`text-[13px] font-semibold tracking-[-0.01em] text-text-primary truncate`), dirty dot (`text-accent text-[10px] leading-none` rendering `●`).
  - Right (`flex items-center gap-2 shrink-0`):
    - **Visual | Source** segmented pill (`.liquid-glass-capsule h-8 rounded-full p-0.5 flex items-center`): active button MUST retain `bg-surface` (`bg-surface text-text-primary shadow-xs font-medium`), inactive `text-text-muted hover:text-text-primary`.
    - **Tools Capsule** (`.liquid-glass-capsule h-8 rounded-full px-1 flex items-center gap-0.5`): AI Assistant (`aiPanelOpen ? "bg-accent-soft text-accent" : "text-text-muted hover:text-text-primary hover:bg-hover-bg"`), hairline divider, Settings popover button.
    - Settings dropdown (`.glass-pop rounded-2xl py-1.5 px-1.5 w-60 z-50`):
      - Quick Appearance row (when `onSelectTheme` provided): 3 compact segmented pill buttons (`Light`, `Dark`, `Sage`) calling `onSelectTheme("light" | "dark" | "green")`, followed by `.glass-pop-divider`.
      - `Settings` (`⌘,`), divider, `Keyboard Shortcuts` (`⌘?`).

In `src/components/Sidebar.tsx`:
- Add optional `currentFilePath?: string | null` prop.
- Style Recent Files rows as crisp rounded pills (`mx-2 px-2.5 py-2 rounded-[10px]`) with active state (`file.path === currentFilePath ? "bg-accent-soft text-accent" : "hover:bg-hover-bg active:bg-active-bg"`), clean icon container (`rounded-[8px]`), bold `13px` title, muted timestamp, hover remove button.
- Style Outline headings with level-based typography (`level === 1 ? "font-semibold text-text-primary" : level === 2 ? "font-medium text-text-secondary" : "text-text-muted text-[12.5px]"`) and subtle left indent guide.
- Fix `scrollToHeading(pos)` to scroll the editor's scroll container (`editor.view.dom.closest(".overflow-y-auto")`) smoothly rather than `window.scrollTo` (falling back gracefully if not found).

In `src/App.tsx`:
- Destructure `{ theme, setTheme, toggleTheme } = useTheme();`.
- Root container: `<div className="h-screen flex flex-col bg-bg-chrome text-text-primary">`.
- Pass `theme={theme}` and `onSelectTheme={setTheme}` to `<TitleBar ... />` and `<AISettingsPanel ... />`.
- Pass `currentFilePath={fileState.path}` to `<Sidebar ... />`.
- Left sidebar container (when `!zenMode && sidebarVisible`):
  `className="w-[244px] ml-2.5 mb-2 rounded-[16px] liquid-glass-panel overflow-hidden flex flex-col shrink-0"`
- Main editor container (when `!zenMode`):
  `className="flex-1 flex overflow-hidden min-w-0 mx-2.5 mb-2 rounded-[16px] editor-sheet relative"`
- Right AI chat sidebar container (when `!zenMode && aiPanelVisible`):
  `className="w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l border-border flex flex-col shrink-0 overflow-hidden"`
- Upgrade drag-over overlay and floating toasts (`exporting`, `ollama.isGenerating`, `notification`) to `.glass-pop rounded-2xl / rounded-full` capsules.

- [ ] **Step 4: Run tests to verify pass**

Run:
```bash
npx vitest run src/components/TitleBar.test.tsx src/components/Sidebar.test.tsx src/App.test.tsx
```
Expected: All pass.

- [ ] **Step 5: Commit Task 4**

```bash
git add src/components/TitleBar.tsx src/components/TitleBar.test.tsx src/components/Sidebar.tsx src/components/Sidebar.test.tsx src/App.tsx
git commit -m "feat(ui): redesign TitleBar with Liquid Glass capsules and floating Tahoe Sidebar"
```

---

### Task 5: Bear Editorial Canvas, Source Editors & Rich Block Views

**Files:**
- Modify: `src/hooks/useWysiwygEditor.ts:115-121`
- Modify: `src/components/Editor.tsx:178-193`
- Modify: `src/components/RawProseMirrorEditor.tsx:76-82,182-197`
- Modify: `src/components/SourceCodeEditor.tsx:222-235`
- Modify: `src/components/CodeBlockView.tsx:74-106`
- Modify: `src/components/ImageView.tsx:26-59`

**Interfaces:**
- Consumes: `.bear-prose`, `.editor-sheet`, `.glass-pop-faint` from `src/index.css`.
- Preserves: `.ProseMirror` without `font-mono` in WYSIWYG mode, `.ProseMirror.whitespace-pre` + `font-mono` in Raw mode, zoom wrappers (`tiptap-zoom-wrapper`, `raw-zoom-wrapper`, `source-zoom-wrapper`).

- [ ] **Step 1: Update WYSIWYG, Raw, and Source editor canvas layouts**

In `src/hooks/useWysiwygEditor.ts`:
```ts
        attributes: {
          class:
            "prose prose-sm max-w-[740px] mx-auto w-full focus:outline-none min-h-full px-12 pt-10 pb-24 bear-prose",
        },
```

In `src/components/RawProseMirrorEditor.tsx`:
```ts
        attributes: {
          class:
            "prose prose-sm max-w-[820px] mx-auto w-full focus:outline-none min-h-full px-10 pt-8 pb-24 font-mono text-[13.5px] leading-[1.7] whitespace-pre",
        },
```
And change the outer scroll container class to `"flex-1 overflow-auto bg-bg-editor relative"`.

In `src/components/SourceCodeEditor.tsx`:
- Update `sharedClasses` padding from `p-4` to `px-6 py-5` for generous editorial breathing room inside the solid rounded sheet.

In `src/components/ImageView.tsx`:
- Give the image a subtle crisp rim (`border border-border rounded-[12px]`) and ensure `.image-size-selector` uses `glass-pop-faint rounded-full`.

- [ ] **Step 2: Run editor & block tests**

Run:
```bash
npx vitest run src/components/Editor.test.tsx src/components/SourceCodeEditor.test.tsx src/extensions/CodeBlock.test.tsx src/App.test.tsx
```
Expected: All pass.

- [ ] **Step 3: Commit Task 5**

```bash
git add src/hooks/useWysiwygEditor.ts src/components/Editor.tsx src/components/RawProseMirrorEditor.tsx src/components/SourceCodeEditor.tsx src/components/CodeBlockView.tsx src/components/ImageView.tsx
git commit -m "feat(editor): apply centered 740px Bear editorial canvas and refined block chrome"
```

---

### Task 6: Floating Liquid Glass `AIChatSidebar`, `StatusBar` & Inline Overlays

**Files:**
- Modify: `src/components/AIChatSidebar.tsx:691-1044`
- Modify: `src/components/StatusBar.tsx:37-98`
- Modify: `src/components/FindReplaceBar.tsx:340-424`
- Modify: `src/components/AIEditToolbar.tsx:90-126,623-1215`
- Modify: `src/components/SlashCommandMenu.tsx:326-390`
- Modify: `src/components/LinkMenu.tsx:96-239`
- Modify: `src/components/TableContextMenu.tsx:45-125`
- Modify: `src/components/TableToolbar.tsx:63-131`

**Interfaces:**
- Consumes: `.glass-pop`, `.macos-range`, `bg-hover-bg`, `bg-active-bg`, `bg-surface-subtle`, `bg-accent-soft`, `bg-bg-chrome`.
- Preserves: All `data-testid`s, ARIA labels, titles, and ALL `isZenMode` classes in `AIEditToolbar.tsx` and `LinkMenu.tsx`.

- [ ] **Step 1: Upgrade `AIChatSidebar.tsx` to floating Liquid Glass styling**

Replace hardcoded `bg-black/5`, `hover:bg-black/5`, and opaque `bg-bg-sidebar` inside `AIChatSidebar.tsx`:
- Outer wrapper: `flex flex-col h-full bg-transparent select-none` (the parent `<aside>` in `App.tsx` provides `.liquid-glass-panel`).
- Header: `px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2 shrink-0`.
- Backend switcher pill: `bg-hover-bg border border-border rounded-full p-0.5`, active tab `bg-surface text-text-primary shadow-xs rounded-full`.
- Model `<select>`: `bg-surface-subtle border border-border rounded-lg`.
- User bubbles: `bg-accent text-white rounded-2xl rounded-br-md shadow-xs`.
- Assistant cards: `bg-surface border border-border text-text-primary rounded-2xl rounded-bl-md shadow-2xs`.
- Quick prompts & quick transform pills: `bg-surface/80 hover:bg-surface border border-border hover:border-accent/40`.
- Autocomplete popover: `glass-pop rounded-2xl z-30 py-1.5 px-1` with `bg-accent-soft text-accent` highlight.
- Composer box: `bg-surface border border-border focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 rounded-2xl`.

- [ ] **Step 2: Upgrade `StatusBar.tsx` to slim chrome-integrated macOS footer**

In `src/components/StatusBar.tsx`:
- Footer class: `h-7 bg-bg-chrome text-[11px] text-text-muted flex items-center justify-between px-4 select-none shrink-0 z-20`.
- Zoom out/in buttons: `p-1 rounded-full text-text-muted hover:text-text-primary hover:bg-hover-bg disabled:opacity-30 transition-colors`.
- Range slider: `w-20 md:w-28 macos-range`.
- Reset zoom button: `min-w-[2.75rem] px-1.5 py-0.5 rounded-full text-center font-mono tabular-nums hover:text-text-primary hover:bg-hover-bg transition-colors cursor-pointer`.

- [ ] **Step 3: Upgrade `FindReplaceBar.tsx`, `AIEditToolbar.tsx`, `SlashCommandMenu.tsx`, `LinkMenu.tsx`, `TableContextMenu.tsx`, and `TableToolbar.tsx`**

- `FindReplaceBar.tsx`: position `top-[58px]`, panel `rounded-2xl glass-pop px-3 py-2`, inputs `bg-surface-subtle border-border rounded-lg focus:border-accent`, buttons `hover:bg-hover-bg rounded-lg`.
- `AIEditToolbar.tsx`:
  - In `!isZenMode` branches ONLY (never modify `isZenMode` branches!):
    - `FormatButton`: `isActive ? "bg-accent-soft text-accent" : "text-text-muted hover:bg-hover-bg hover:text-text-primary"`.
    - Collapsed toolbar container: `"glass-pop-toolbar glass-pop rounded-xl"`.
    - Expanded dialog container: `"glass-pop rounded-2xl"`, header `border-border bg-surface-subtle/50`, model select & toggles & quick actions using `bg-hover-bg hover:bg-active-bg` / `bg-surface-subtle`, error box `bg-red-500/10 border-red-500/25`.
- `SlashCommandMenu.tsx`: container `rounded-2xl glass-pop`, active item `bg-accent-soft !text-accent`, hover `hover:bg-hover-bg`, icon slots `bg-hover-bg`.
- `LinkMenu.tsx` (non-Zen branches only): `rounded-2xl glass-pop`, semantic `hover:bg-hover-bg` / `bg-accent-soft` / `bg-surface-subtle`.
- `TableContextMenu.tsx` & `TableToolbar.tsx`: `rounded-2xl glass-pop` / `rounded-xl glass-pop`.

- [ ] **Step 4: Run all overlay, AI sidebar, and StatusBar unit tests**

Run:
```bash
npx vitest run src/components/AIChatSidebar.test.tsx src/components/StatusBar.test.tsx src/components/FindReplaceBar.test.tsx src/components/AIEditToolbar.test.tsx src/components/LinkMenu.test.tsx
```
Expected: All pass.

- [ ] **Step 5: Commit Task 6**

```bash
git add src/components/AIChatSidebar.tsx src/components/StatusBar.tsx src/components/FindReplaceBar.tsx src/components/AIEditToolbar.tsx src/components/SlashCommandMenu.tsx src/components/LinkMenu.tsx src/components/TableContextMenu.tsx src/components/TableToolbar.tsx
git commit -m "feat(ui): style AI chat sidebar, status bar, and floating overlays with Liquid Glass"
```

---

### Task 7: macOS System Settings Sheet (`AISettingsPanel`), `ShortcutsHelp`, `AboutDialog` & Final Verification

**Files:**
- Modify: `src/components/AISettingsPanel.tsx:1-490,652-1294`
- Modify: `src/components/AISettingsPanel.test.tsx:35-45,125-145`
- Modify: `src/components/ShortcutsHelp.tsx:77-132`
- Modify: `src/components/AboutDialog.tsx:25-79`

**Interfaces:**
- Consumes: `Theme` from `src/hooks/useTheme.ts`, `.liquid-glass-panel`, `.glass-pop`, `bg-hover-bg`, `bg-surface-subtle`, `bg-accent-soft`.
- Produces:
  - `AISettingsPanelProps` widens `theme: Theme` and adds optional `onSelectTheme?: (theme: Theme) => void` (keeps `onToggleTheme` for backward compatibility).

- [ ] **Step 1: Update `AISettingsPanel.test.tsx` for the 3-theme Appearance selector (TDD)**

In `src/components/AISettingsPanel.test.tsx`:
- Add `onSelectTheme: vi.fn()` to `baseProps`.
- Update the theme test to verify clicking `"Dark"` and `"Sage"` calls `onSelectTheme("dark")` and `onSelectTheme("green")` (and clicking when `onSelectTheme` is omitted falls back to `onToggleTheme`):

```tsx
  it("selects Light, Dark, or Sage theme via segmented control", () => {
    const onSelectTheme = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        theme="light"
        onSelectTheme={onSelectTheme}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Dark/i }));
    expect(onSelectTheme).toHaveBeenCalledWith("dark");
    fireEvent.click(screen.getByRole("button", { name: /Sage/i }));
    expect(onSelectTheme).toHaveBeenCalledWith("green");
  });
```

- [ ] **Step 2: Run `AISettingsPanel.test.tsx` to verify failure**

Run:
```bash
npx vitest run src/components/AISettingsPanel.test.tsx
```
Expected: FAIL (no Dark/Sage buttons yet).

- [ ] **Step 3: Redesign `AISettingsPanel.tsx`, `ShortcutsHelp.tsx`, and `AboutDialog.tsx`**

In `src/components/AISettingsPanel.tsx`:
- Import `Moon, Leaf` from `lucide-react` and `type { Theme }` from `../hooks/useTheme`.
- Update props: `theme: Theme; onToggleTheme: () => void; onSelectTheme?: (theme: Theme) => void;`.
- Render centered floating macOS System Settings sheet over a subtle frosted scrim:
  - Backdrop: `<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4" onClick={onClose}>`
  - Sheet window: `<div className="relative flex w-full max-w-[940px] h-[min(80vh,720px)] rounded-[20px] liquid-glass-panel overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>`
  - Left rail: `w-56 border-r border-border flex flex-col shrink-0 bg-transparent`, crisp search input (`bg-surface-subtle`), pill category buttons (`active ? "bg-accent-soft text-accent font-medium" : "text-text-primary hover:bg-hover-bg"`).
  - Main pane: `flex-1 overflow-y-auto relative bg-bg-primary`, close button top-right (`hover:bg-hover-bg`).
  - General → Theme row: 3-way segmented control (`Light`, `Dark`, `Sage`) inside `bg-hover-bg rounded-xl p-1 flex items-center gap-1`:
    ```tsx
    {([
      { id: "light" as const, label: "Light", icon: Sun },
      { id: "dark" as const, label: "Dark", icon: Moon },
      { id: "green" as const, label: "Sage", icon: Leaf },
    ]).map((opt) => {
      const Icon = opt.icon;
      const active = theme === opt.id;
      return (
        <button
          key={opt.id}
          type="button"
          onClick={() => (onSelectTheme ? onSelectTheme(opt.id) : onToggleTheme())}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all active:scale-[0.97] ${
            active
              ? "bg-surface text-text-primary shadow-xs"
              : "text-text-muted hover:text-text-primary"
          }`}
        >
          <Icon size={13} className={active ? "text-accent" : ""} />
          <span>{opt.label}</span>
        </button>
      );
    })}
    ```
  - Replace all remaining `bg-black/5`, `hover:bg-black/5`, `bg-black/[0.03]`, `bg-red-50` inside `AISettingsPanel.tsx` with semantic `bg-hover-bg`, `hover:bg-hover-bg`, `bg-surface-subtle`, `bg-red-500/10 border-red-500/25`.

In `src/components/ShortcutsHelp.tsx`:
- Upgrade backdrop (`bg-black/30 backdrop-blur-sm`), modal (`glass-pop rounded-[20px]`), and `<kbd>` badges (`bg-surface-subtle border border-border rounded-md px-1.5 py-0.5 text-[11px] font-mono text-text-secondary`).

In `src/components/AboutDialog.tsx`:
- Upgrade backdrop (`bg-black/30 backdrop-blur-md`) and card (`w-[340px] rounded-[22px] glass-pop overflow-hidden`), keeping logo, name, version, tagline, repo link, and author intact.

- [ ] **Step 4: Run complete verification suite (Vitest + TypeScript/Vite Build + Rust `cargo check`)**

Run:
```bash
npm run test:unit && npm run build && (cd src-tauri && cargo check)
```
Expected:
- All 53+ Vitest test files pass (0 failures).
- `tsc -b && vite build` succeeds cleanly (0 TypeScript errors).
- `cargo check` succeeds cleanly in `src-tauri` (0 Rust errors).

- [ ] **Step 5: Commit Task 7**

```bash
git add src/components/AISettingsPanel.tsx src/components/AISettingsPanel.test.tsx src/components/ShortcutsHelp.tsx src/components/AboutDialog.tsx
git commit -m "feat(ui): redesign Settings sheet, Shortcuts, and About dialogs in macOS Liquid Glass"
```
