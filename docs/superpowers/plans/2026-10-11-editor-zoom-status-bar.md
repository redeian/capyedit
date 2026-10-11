# Editor Zoom Slider & Bottom Status Bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Microsoft Word-style bottom status bar with zoom controls (`[-] ────●──── [+] 100%`) and live document statistics, enabling proportional editor zoom (50%–200%) and keyboard shortcuts (`⌘+`/`⌘-`/`⌘0`).

**Architecture:** Create a `useEditorZoom` hook managing persisted zoom level (50%–200%) and a `StatusBar` component rendering live document stats (words/chars or lines/chars) and Word-styled zoom slider with percentage reset. Apply CSS `zoom` to the content views across TipTap WYSIWYG, Raw Markdown, and Source Code editors, wiring up keyboard shortcuts and General Settings status bar toggle in `App.tsx`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, Lucide icons, Vitest, Testing Library.

## Global Constraints
- Zoom range: 50% to 200%, default 100%, increment/decrement step of 10%.
- LocalStorage keys: `capyedit-editor-zoom` (number) and `capyedit-show-status-bar` (boolean).
- Keyboard shortcuts: `⌘=` / `⌘+` (Zoom In), `⌘-` (Zoom Out), `⌘0` (Reset Zoom to 100%).
- Bottom status bar is hidden when `zenMode` is active or when toggled off in General Settings.
- Zero test regressions on existing 484 unit tests.

---

### Task 1: `useEditorZoom` Hook

**Files:**
- Create: `src/hooks/useEditorZoom.ts`
- Test: `src/hooks/useEditorZoom.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function useEditorZoom(): {
    zoom: number;
    setZoom: (val: number) => void;
    zoomIn: () => void;
    zoomOut: () => void;
    resetZoom: () => void;
  };
  ```

- [ ] **Step 1: Write the failing unit tests for `useEditorZoom`**

Create `src/hooks/useEditorZoom.test.ts`:
```ts
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEditorZoom, MIN_ZOOM, MAX_ZOOM, DEFAULT_ZOOM } from "./useEditorZoom";

describe("useEditorZoom", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("initializes with default zoom of 100", () => {
    const { result } = renderHook(() => useEditorZoom());
    expect(result.current.zoom).toBe(100);
  });

  it("loads stored zoom from localStorage", () => {
    localStorage.setItem("capyedit-editor-zoom", "130");
    const { result } = renderHook(() => useEditorZoom());
    expect(result.current.zoom).toBe(130);
  });

  it("clamps stored zoom between MIN_ZOOM and MAX_ZOOM", () => {
    localStorage.setItem("capyedit-editor-zoom", "300");
    const { result } = renderHook(() => useEditorZoom());
    expect(result.current.zoom).toBe(MAX_ZOOM);

    localStorage.setItem("capyedit-editor-zoom", "20");
    const { result: lowResult } = renderHook(() => useEditorZoom());
    expect(lowResult.current.zoom).toBe(MIN_ZOOM);
  });

  it("updates zoom and persists to localStorage", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.setZoom(150);
    });
    expect(result.current.zoom).toBe(150);
    expect(localStorage.getItem("capyedit-editor-zoom")).toBe("150");
  });

  it("increments zoom with zoomIn by 10% clamped at MAX_ZOOM", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.zoomIn();
    });
    expect(result.current.zoom).toBe(110);

    act(() => {
      result.current.setZoom(200);
      result.current.zoomIn();
    });
    expect(result.current.zoom).toBe(200);
  });

  it("decrements zoom with zoomOut by 10% clamped at MIN_ZOOM", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.zoomOut();
    });
    expect(result.current.zoom).toBe(90);

    act(() => {
      result.current.setZoom(50);
      result.current.zoomOut();
    });
    expect(result.current.zoom).toBe(50);
  });

  it("resets zoom to DEFAULT_ZOOM with resetZoom", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.setZoom(170);
    });
    expect(result.current.zoom).toBe(170);

    act(() => {
      result.current.resetZoom();
    });
    expect(result.current.zoom).toBe(DEFAULT_ZOOM);
    expect(localStorage.getItem("capyedit-editor-zoom")).toBe("100");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hooks/useEditorZoom.test.ts`
Expected: FAIL with "Cannot find module './useEditorZoom'"

- [ ] **Step 3: Implement `useEditorZoom` hook**

Create `src/hooks/useEditorZoom.ts`:
```ts
import { useState, useEffect, useCallback } from "react";

export const STORAGE_KEY_ZOOM = "capyedit-editor-zoom";
export const MIN_ZOOM = 50;
export const MAX_ZOOM = 200;
export const DEFAULT_ZOOM = 100;
export const ZOOM_STEP = 10;

function clampZoom(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_ZOOM;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(val)));
}

export function useEditorZoom() {
  const [zoom, setZoomState] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_ZOOM;
    const stored = parseInt(localStorage.getItem(STORAGE_KEY_ZOOM) || "", 10);
    return Number.isFinite(stored) ? clampZoom(stored) : DEFAULT_ZOOM;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ZOOM, String(zoom));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [zoom]);

  const setZoom = useCallback((val: number) => {
    setZoomState(clampZoom(val));
  }, []);

  const zoomIn = useCallback(() => {
    setZoomState((prev) => clampZoom(prev + ZOOM_STEP));
  }, []);

  const zoomOut = useCallback(() => {
    setZoomState((prev) => clampZoom(prev - ZOOM_STEP));
  }, []);

  const resetZoom = useCallback(() => {
    setZoomState(DEFAULT_ZOOM);
  }, []);

  return { zoom, setZoom, zoomIn, zoomOut, resetZoom };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/hooks/useEditorZoom.test.ts`
Expected: PASS with 7 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useEditorZoom.ts src/hooks/useEditorZoom.test.ts
git commit -m "feat: add useEditorZoom hook with local persistence"
```

---

### Task 2: Extend `useGeneralSettings` with `showStatusBar`

**Files:**
- Modify: `src/hooks/useGeneralSettings.ts`
- Modify: `src/hooks/useGeneralSettings.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function useGeneralSettings(): {
    recentFilesCount: number;
    setRecentFilesCount: (n: number) => void;
    showStatusBar: boolean;
    setShowStatusBar: (show: boolean) => void;
  };
  ```

- [ ] **Step 1: Write the failing tests in `useGeneralSettings.test.ts`**

Update `src/hooks/useGeneralSettings.test.ts`:
```ts
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useGeneralSettings } from "./useGeneralSettings";

describe("useGeneralSettings", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults recentFilesCount to 5", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.recentFilesCount).toBe(5);
  });

  it("defaults showStatusBar to true", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.showStatusBar).toBe(true);
  });

  it("loads showStatusBar from localStorage", () => {
    localStorage.setItem("capyedit-show-status-bar", "false");
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.showStatusBar).toBe(false);
  });

  it("updates showStatusBar and persists to localStorage", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => {
      result.current.setShowStatusBar(false);
    });
    expect(result.current.showStatusBar).toBe(false);
    expect(localStorage.getItem("capyedit-show-status-bar")).toBe("false");

    act(() => {
      result.current.setShowStatusBar(true);
    });
    expect(result.current.showStatusBar).toBe(true);
    expect(localStorage.getItem("capyedit-show-status-bar")).toBe("true");
  });

  it("persists count changes to localStorage", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => {
      result.current.setRecentFilesCount(10);
    });
    expect(result.current.recentFilesCount).toBe(10);
    expect(localStorage.getItem("capyedit-recent-files-count")).toBe("10");
  });

  it("clamps count between 1 and 20", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => {
      result.current.setRecentFilesCount(99);
    });
    expect(result.current.recentFilesCount).toBe(20);

    act(() => {
      result.current.setRecentFilesCount(-5);
    });
    expect(result.current.recentFilesCount).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hooks/useGeneralSettings.test.ts`
Expected: FAIL with `result.current.showStatusBar` is undefined.

- [ ] **Step 3: Update `src/hooks/useGeneralSettings.ts` implementation**

Update `src/hooks/useGeneralSettings.ts`:
```ts
import { useState, useEffect, useCallback } from "react";

const RECENT_FILES_KEY = "capyedit-recent-files-count";
const STATUS_BAR_KEY = "capyedit-show-status-bar";
const DEFAULT_COUNT = 5;
const MIN_COUNT = 1;
const MAX_COUNT = 20;

/**
 * General app settings persisted to localStorage.
 * - recentFilesCount: how many recent files to show in the sidebar panel.
 * - showStatusBar: whether to display the bottom status bar.
 */
export function useGeneralSettings() {
  const [recentFilesCount, setRecentFilesCountState] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_COUNT;
    const stored = parseInt(localStorage.getItem(RECENT_FILES_KEY) || "", 10);
    return Number.isFinite(stored) && stored >= MIN_COUNT && stored <= MAX_COUNT
      ? stored
      : DEFAULT_COUNT;
  });

  const [showStatusBar, setShowStatusBarState] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const stored = localStorage.getItem(STATUS_BAR_KEY);
    return stored === null ? true : stored === "true";
  });

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_FILES_KEY, String(recentFilesCount));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [recentFilesCount]);

  useEffect(() => {
    try {
      localStorage.setItem(STATUS_BAR_KEY, String(showStatusBar));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [showStatusBar]);

  const setRecentFilesCount = useCallback((n: number) => {
    setRecentFilesCountState(
      Math.max(MIN_COUNT, Math.min(MAX_COUNT, Math.round(n))),
    );
  }, []);

  const setShowStatusBar = useCallback((show: boolean) => {
    setShowStatusBarState(Boolean(show));
  }, []);

  return { recentFilesCount, setRecentFilesCount, showStatusBar, setShowStatusBar };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/hooks/useGeneralSettings.test.ts`
Expected: PASS with 6 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useGeneralSettings.ts src/hooks/useGeneralSettings.test.ts
git commit -m "feat(settings): add showStatusBar setting with localStorage persistence"
```

---

### Task 3: `StatusBar` Component

**Files:**
- Create: `src/components/StatusBar.tsx`
- Test: `src/components/StatusBar.test.tsx`

**Interfaces:**
- Consumes:
  ```ts
  interface StatusBarProps {
    content: string;
    isMarkdown?: boolean;
    zoom: number;
    onZoomChange: (val: number) => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetZoom: () => void;
  }
  ```
- Produces:
  - Accessible MS Word-styled status bar rendered with `data-testid="status-bar"`.

- [ ] **Step 1: Write the failing unit tests for `StatusBar`**

Create `src/components/StatusBar.test.tsx`:
```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { StatusBar } from "./StatusBar";

describe("StatusBar", () => {
  it("renders live word and character counts for markdown", () => {
    render(
      <StatusBar
        content="Hello world this is a test"
        isMarkdown={true}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
      />
    );

    const stats = screen.getByTestId("status-bar-stats");
    expect(stats.textContent).toContain("6 words");
    expect(stats.textContent).toContain("26 characters");
  });

  it("renders line and character counts for non-markdown code", () => {
    render(
      <StatusBar
        content={"line1\nline2\nline3"}
        isMarkdown={false}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
      />
    );

    const stats = screen.getByTestId("status-bar-stats");
    expect(stats.textContent).toContain("3 lines");
    expect(stats.textContent).toContain("17 characters");
  });

  it("handles empty content gracefully", () => {
    render(
      <StatusBar
        content=""
        isMarkdown={true}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
      />
    );

    const stats = screen.getByTestId("status-bar-stats");
    expect(stats.textContent).toContain("0 words");
    expect(stats.textContent).toContain("0 characters");
  });

  it("renders the zoom percentage and triggers reset on click", () => {
    const onReset = vi.fn();
    render(
      <StatusBar
        content="Test"
        zoom={140}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={onReset}
      />
    );

    const resetBtn = screen.getByTestId("zoom-reset-btn");
    expect(resetBtn.textContent).toContain("140%");
    fireEvent.click(resetBtn);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("calls onZoomIn and onZoomOut on button clicks", () => {
    const onZoomIn = vi.fn();
    const onZoomOut = vi.fn();
    render(
      <StatusBar
        content="Test"
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onResetZoom={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId("zoom-in-btn"));
    expect(onZoomIn).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("zoom-out-btn"));
    expect(onZoomOut).toHaveBeenCalledTimes(1);
  });

  it("updates slider and calls onZoomChange", () => {
    const onZoomChange = vi.fn();
    render(
      <StatusBar
        content="Test"
        zoom={100}
        onZoomChange={onZoomChange}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
      />
    );

    const slider = screen.getByTestId("zoom-slider");
    fireEvent.change(slider, { target: { value: "125" } });
    expect(onZoomChange).toHaveBeenCalledWith(125);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/StatusBar.test.tsx`
Expected: FAIL with "Cannot find module './StatusBar'"

- [ ] **Step 3: Implement `StatusBar.tsx`**

Create `src/components/StatusBar.tsx`:
```tsx
import { useMemo, memo } from "react";
import { Minus, Plus } from "lucide-react";

interface StatusBarProps {
  content: string;
  isMarkdown?: boolean;
  zoom: number;
  onZoomChange: (val: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
}

export const StatusBar = memo(function StatusBar({
  content,
  isMarkdown = true,
  zoom,
  onZoomChange,
  onZoomIn,
  onZoomOut,
  onResetZoom,
}: StatusBarProps) {
  const stats = useMemo(() => {
    const text = content || "";
    const charCount = text.length;

    if (isMarkdown) {
      // Word count: split by whitespace, filter non-empty tokens
      const words = text.trim().split(/\s+/).filter(Boolean).length;
      return `${words.toLocaleString()} ${words === 1 ? "word" : "words"}  ·  ${charCount.toLocaleString()} ${charCount === 1 ? "character" : "characters"}`;
    } else {
      const lineCount = text.length === 0 ? 0 : (text.match(/\n/g) || []).length + 1;
      return `${lineCount.toLocaleString()} ${lineCount === 1 ? "line" : "lines"}  ·  ${charCount.toLocaleString()} ${charCount === 1 ? "character" : "characters"}`;
    }
  }, [content, isMarkdown]);

  return (
    <footer
      data-testid="status-bar"
      className="h-6 border-t border-border bg-bg-sidebar/95 text-[11px] text-text-muted flex items-center justify-between px-3 select-none shrink-0 z-20"
    >
      {/* Document Stats (Left) */}
      <div data-testid="status-bar-stats" className="font-mono tracking-tight text-text-muted truncate">
        {stats}
      </div>

      {/* Word-style Zoom Controls (Right) */}
      <div className="flex items-center gap-1.5 shrink-0 ml-4">
        <button
          type="button"
          data-testid="zoom-out-btn"
          onClick={onZoomOut}
          disabled={zoom <= 50}
          className="p-0.5 rounded text-text-muted hover:text-text-primary hover:bg-black/5 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Zoom out (⌘-)"
        >
          <Minus size={11} strokeWidth={2.5} />
        </button>

        <input
          type="range"
          data-testid="zoom-slider"
          min={50}
          max={200}
          step={5}
          value={zoom}
          onChange={(e) => onZoomChange(Number(e.target.value))}
          className="w-20 md:w-28 h-1 bg-border rounded-lg appearance-none cursor-pointer accent-accent"
          title={`Zoom: ${zoom}%`}
        />

        <button
          type="button"
          data-testid="zoom-in-btn"
          onClick={onZoomIn}
          disabled={zoom >= 200}
          className="p-0.5 rounded text-text-muted hover:text-text-primary hover:bg-black/5 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Zoom in (⌘+)"
        >
          <Plus size={11} strokeWidth={2.5} />
        </button>

        <button
          type="button"
          data-testid="zoom-reset-btn"
          onClick={onResetZoom}
          className="w-10 text-right font-mono hover:text-text-primary hover:underline cursor-pointer ml-0.5"
          title="Reset zoom to 100% (⌘0)"
        >
          {zoom}%
        </button>
      </div>
    </footer>
  );
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/StatusBar.test.tsx`
Expected: PASS with 6 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/components/StatusBar.tsx src/components/StatusBar.test.tsx
git commit -m "feat(ui): add StatusBar component with live stats and MS Word zoom slider"
```

---

### Task 4: Zoom Scaling in Editor Components

**Files:**
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/RawProseMirrorEditor.tsx`
- Modify: `src/components/SourceCodeEditor.tsx`

**Interfaces:**
- Consumes:
  - `zoom?: number` prop added to `EditorProps`, `RawProseMirrorEditorProps`, and `SourceCodeEditorProps`.
- Produces:
  - Applies `zoom: (zoom ?? 100) / 100` via inline CSS style on the inner scrollable/content element so that scrollbars remain native on the container while content scales cleanly.

- [ ] **Step 1: Update `src/components/Editor.tsx`**

1. In `interface EditorProps`:
   ```ts
   /** Editor zoom percentage (50 - 200). Defaults to 100. */
   zoom?: number;
   ```
2. Accept `zoom = 100` in `TipTapEditor({ ..., zoom = 100 })`.
3. Wrap `EditorContent` with zoom style:
   ```tsx
   return (
     <div
       ref={scrollRef}
       className="flex-1 overflow-y-auto bg-bg-editor relative"
     >
       <TableContextMenu editor={editor} />
       <div
         data-testid="tiptap-zoom-wrapper"
         style={{
           zoom: zoom / 100,
           minHeight: "100%",
         }}
       >
         <EditorContent editor={editor} />
       </div>

       {/* Slash command menu */}
       {slashMenuPos && (
         <SlashCommandMenu
           editor={editor}
           position={slashMenuPos}
           onClose={closeSlashMenu}
           deleteTriggerRef={slashHadTriggerRef}
           onOpenAI={onOpenAI}
           onOpenHermes={onOpenHermes}
         />
       )}
     </div>
   );
   ```

- [ ] **Step 2: Update `src/components/RawProseMirrorEditor.tsx`**

1. In `interface RawProseMirrorEditorProps`:
   ```ts
   zoom?: number;
   ```
2. Accept `zoom = 100` in `RawProseMirrorEditor`.
3. Wrap `EditorContent`:
   ```tsx
   return (
     <div
       ref={scrollRef}
       className="flex-1 overflow-y-auto bg-bg-editor relative"
     >
       <div
         data-testid="raw-zoom-wrapper"
         style={{
           zoom: zoom / 100,
           minHeight: "100%",
         }}
       >
         <EditorContent editor={editor} />
       </div>
     </div>
   );
   ```

- [ ] **Step 3: Update `src/components/SourceCodeEditor.tsx`**

1. In `interface SourceCodeEditorProps`:
   ```ts
   zoom?: number;
   ```
2. Accept `zoom = 100` in `SourceCodeEditor`.
3. Wrap the shared editor body with `style={{ zoom: zoom / 100 }}`:
   ```tsx
   return (
     <div className="flex-1 overflow-hidden bg-bg-editor relative">
       <div
         data-testid="source-zoom-wrapper"
         className="absolute inset-0 w-full h-full"
         style={{ zoom: zoom / 100 }}
       >
         <div
           ref={highlightRef}
           aria-hidden
           className={`${sharedClasses} overflow-hidden pointer-events-none`}
         >
           <code
             className="hljs block"
             style={{ fontFamily: MONO }}
             dangerouslySetInnerHTML={{ __html: html + "\n" }}
           />
         </div>
         {matchHtml && (
           <div
             ref={matchHighlightRef}
             aria-hidden
             className={`${sharedClasses} overflow-hidden pointer-events-none`}
           >
             <code
               className="find-highlight-layer block"
               style={{ fontFamily: MONO }}
               dangerouslySetInnerHTML={{ __html: matchHtml + "\n" }}
             />
           </div>
         )}
         <textarea
           ref={textareaRef}
           value={content}
           onChange={(e) => onUpdate(e.target.value)}
           onScroll={handleScroll}
           onKeyDown={handleKeyDown}
           spellCheck={false}
           autoCapitalize="off"
           autoComplete="off"
           autoCorrect="off"
           className={`${sharedClasses} source-code-textarea resize-none bg-transparent text-transparent caret-[color:var(--text-primary)] outline-none overflow-auto`}
           style={{ fontFamily: MONO }}
         />
       </div>
     </div>
   );
   ```

- [ ] **Step 4: Run existing editor unit tests to ensure no regressions**

Run: `npx vitest run src/components/Editor.test.tsx src/components/SourceCodeEditor.test.tsx`
Expected: PASS with all existing tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/components/Editor.tsx src/components/RawProseMirrorEditor.tsx src/components/SourceCodeEditor.tsx
git commit -m "feat(editor): apply zoom scaling to TipTap, Raw, and SourceCode editors"
```

---

### Task 5: App Integration, Shortcuts & General Settings

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/ShortcutsHelp.tsx`
- Modify: `src/components/AISettingsPanel.tsx`
- Modify: `src/components/AISettingsPanel.test.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Consumes:
  - `useEditorZoom()` hook.
  - `useGeneralSettings()` (`showStatusBar`, `setShowStatusBar`).
  - `<StatusBar />` component.
  - Passes `zoom` to `<TipTapEditor>`, `<RawProseMirrorEditor>`, `<SourceCodeEditor>`.
  - Binds shortcuts: `(e.metaKey || e.ctrlKey) && (e.key === "=" || e.key === "+")` -> `zoomIn()`, `(e.metaKey || e.ctrlKey) && e.key === "-"` -> `zoomOut()`, `(e.metaKey || e.ctrlKey) && e.key === "0"` -> `resetZoom()`.

- [ ] **Step 1: Update `ShortcutsHelp.tsx` to document zoom shortcuts**

Add zoom shortcuts to the View/General section in `src/components/ShortcutsHelp.tsx`:
```tsx
{ key: "⌘ +", desc: "Zoom In" },
{ key: "⌘ -", desc: "Zoom Out" },
{ key: "⌘ 0", desc: "Reset Zoom to 100%" },
```

- [ ] **Step 2: Update `AISettingsPanel.tsx` to include Show Status Bar toggle in General tab**

1. Add `showStatusBar?: boolean` and `onToggleShowStatusBar?: () => void` to `AISettingsPanelProps`.
2. In the General settings tab of `AISettingsPanel.tsx`, add a toggle switch:
```tsx
{/* Show Status Bar Toggle */}
<div className="flex items-center justify-between gap-4">
  <div>
    <div className="text-sm font-medium text-text-primary">Status bar</div>
    <p className="text-xs text-text-muted mt-0.5">
      Display word count and zoom slider at the bottom of the window.
    </p>
  </div>
  <button
    data-testid="toggle-status-bar-btn"
    type="button"
    onClick={onToggleShowStatusBar}
    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
      showStatusBar ? "bg-accent" : "bg-border"
    }`}
    role="switch"
    aria-checked={showStatusBar}
  >
    <span
      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
        showStatusBar ? "translate-x-4" : "translate-x-0"
      }`}
    />
  </button>
</div>
```

- [ ] **Step 3: Update `src/App.tsx`**

1. Import `useEditorZoom` and `StatusBar`.
2. Extract `{ recentFilesCount, setRecentFilesCount, showStatusBar, setShowStatusBar } = useGeneralSettings()`.
3. Call `const { zoom, setZoom, zoomIn, zoomOut, resetZoom } = useEditorZoom();`.
4. In `window.addEventListener("keydown", handler)`:
   ```ts
   // Zoom controls (Cmd/Ctrl + '=', '-', '0')
   if (e.metaKey || e.ctrlKey) {
     if (e.key === "=" || e.key === "+") {
       e.preventDefault();
       zoomIn();
       return;
     }
     if (e.key === "-") {
       e.preventDefault();
       zoomOut();
       return;
     }
     if (e.key === "0") {
       e.preventDefault();
       resetZoom();
       return;
     }
   }
   ```
5. Pass `zoom={zoom}` to `<TipTapEditor>`, `<RawProseMirrorEditor>`, and `<SourceCodeEditor>`.
6. Pass `showStatusBar={showStatusBar}` and `onToggleShowStatusBar={() => setShowStatusBar(!showStatusBar)}` to `<AISettingsPanel>`.
7. Render `<StatusBar />` directly below `<div className={zenMode ? ... : "flex flex-1 overflow-hidden"}>` when `!zenMode && showStatusBar`:
   ```tsx
   {!zenMode && showStatusBar && (
     <StatusBar
       content={fileState.content}
       isMarkdown={isMarkdown}
       zoom={zoom}
       onZoomChange={setZoom}
       onZoomIn={zoomIn}
       onZoomOut={zoomOut}
       onResetZoom={resetZoom}
     />
   )}
   ```

- [ ] **Step 4: Update `src/App.test.tsx` and `src/components/AISettingsPanel.test.tsx`**

Add tests for:
- Status bar presence in normal mode.
- Status bar disappearance in Zen mode.
- Keyboard shortcut `⌘=` triggering zoom in.
- Settings panel toggle toggling status bar visibility.

- [ ] **Step 5: Run full test suite**

Run: `npm run test:unit`
Expected: PASS all tests.

- [ ] **Step 6: Commit**

```bash
git add src/App.tsx src/components/ShortcutsHelp.tsx src/components/AISettingsPanel.tsx src/components/AISettingsPanel.test.tsx src/App.test.tsx
git commit -m "feat: integrate StatusBar, zoom shortcuts, and settings toggle into App"
```
