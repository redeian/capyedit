# Present Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a full-screen presentation mode to CapyEdit that splits markdown content into slides (by `---` or headings) with Google Slides-style navigation and transitions.

**Architecture:** A single `PresentMode` React component renders as a full-screen overlay. Slide parsing lives in a separate utility for testability. The component receives raw markdown, parses it into slides, and handles keyboard navigation with CSS transitions.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, TipTap markdown rendering

---

### Task 1: Slide Parsing Utility

**Files:**
- Create: `src/lib/present.ts`
- Test: `src/lib/present.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// src/lib/present.test.ts
import { describe, it, expect } from "vitest";
import { parseSlides } from "./present";

describe("parseSlides", () => {
  it("splits content by --- separators", () => {
    const content = `# Slide 1\n\nContent one\n\n---\n\n# Slide 2\n\nContent two`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toContain("# Slide 1");
    expect(slides[1].markdown).toContain("# Slide 2");
  });

  it("trims whitespace from slides", () => {
    const content = `# Slide 1\n\n---\n\n  \n# Slide 2  \n`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[1].markdown.trim()).toBe("# Slide 2");
  });

  it("filters out empty slides", () => {
    const content = `# Slide 1\n\n---\n\n\n\n---\n\n# Slide 3`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toContain("# Slide 1");
    expect(slides[1].markdown).toContain("# Slide 3");
  });

  it("skips empty first slide when content starts with ---", () => {
    const content = `---\n\n# Slide 1`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toContain("# Slide 1");
  });

  it("falls back to heading split when no --- found", () => {
    const content = `# Intro\n\nSome text\n\n## Details\n\nMore text\n\n# outro\n\nFinal words`;
    const slides = parseSlides(content);
    expect(slides.length).toBeGreaterThanOrEqual(3);
    expect(slides[0].markdown).toContain("# Intro");
    expect(slides[1].markdown).toContain("## Details");
    expect(slides[2].markdown).toContain("# outro");
  });

  it("returns single slide for content with no --- and no headings", () => {
    const content = "Just a paragraph.\n\nAnother paragraph.";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toBe(content);
  });

  it("returns empty array for empty content", () => {
    expect(parseSlides("")).toHaveLength(0);
    expect(parseSlides("  \n\n  ")).toHaveLength(0);
  });

  it("handles --- with surrounding whitespace", () => {
    const content = `# A\n\n  ---  \n\n# B`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
  });

  it("handles --- with no surrounding blank lines", () => {
    const content = `# A\n---\n# B`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/present.test.ts`
Expected: FAIL — module not found errors

- [ ] **Step 3: Write minimal implementation**

```typescript
// src/lib/present.ts
export interface Slide {
  index: number;
  markdown: string;
}

/**
 * Parse markdown content into slides.
 *
 * Splits by `---` separators (a line containing only `---`, optionally
 * with whitespace). Falls back to splitting by H1/H2 headings if no
 * `---` is found. Empty slides are filtered out.
 */
export function parseSlides(content: string): Slide[] {
  if (!content.trim()) return [];

  // Try splitting by --- first
  const separatorRegex = /^---\s*$/m;
  if (separatorRegex.test(content)) {
    const parts = content.split(separatorRegex);
    const slides: Slide[] = [];
    let index = 0;
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) {
        slides.push({ index, markdown: trimmed });
        index++;
      }
    }
    return slides;
  }

  // Fallback: split by H1 or H2 headings
  const headingRegex = /^(#{1,2})\s+/m;
  if (headingRegex.test(content)) {
    const parts = content.split(/(?=^#{1,2}\s+)/m);
    const slides: Slide[] = [];
    let index = 0;
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) {
        slides.push({ index, markdown: trimmed });
        index++;
      }
    }
    return slides.length > 0 ? slides : [{ index: 0, markdown: content.trim() }];
  }

  // No separators, no headings — single slide
  return [{ index: 0, markdown: content.trim() }];
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/present.test.ts`
Expected: PASS — all 9 tests pass

- [ ] **Step 5: Commit**

```bash
git add src/lib/present.ts src/lib/present.test.ts
git commit -m "feat: add slide parsing utility for present mode"
```

---

### Task 2: PresentMode Component

**Files:**
- Create: `src/components/PresentMode.tsx`
- Test: `src/components/PresentMode.test.tsx`

- [ ] **Step 1: Write the failing tests**

```typescript
// src/components/PresentMode.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PresentMode } from "./PresentMode";

// Mock the markdown converter
vi.mock("../lib/markdown", () => ({
  markdownToHtml: (md: string) => `<div>${md}</div>`,
}));

// Mock Fullscreen API
beforeEach(() => {
  vi.spyOn(Element.prototype, "requestFullscreen").mockResolvedValue(undefined);
  vi.spyOn(document, "exitFullscreen").mockResolvedValue(undefined);
});

describe("PresentMode", () => {
  it("renders the first slide", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("# Slide 1")).toBeTruthy();
  });

  it("navigates to next slide on ArrowRight", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("# Slide 2")).toBeTruthy();
  });

  it("navigates to previous slide on ArrowLeft", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2\n\n---\n\n# Slide 3";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    // Go to slide 3
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("# Slide 3")).toBeTruthy();
    // Go back to slide 2
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("# Slide 2")).toBeTruthy();
  });

  it("calls onExit when Escape is pressed", () => {
    const onExit = vi.fn();
    render(<PresentMode content="# Hello" theme="light" onExit={onExit} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("calls onExit when Cmd+Shift+P is pressed", () => {
    const onExit = vi.fn();
    render(<PresentMode content="# Hello" theme="light" onExit={onExit} />);
    fireEvent.keyDown(window, { key: "p", metaKey: true, shiftKey: true });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("wraps around from last to first slide", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("# Slide 1")).toBeTruthy();
  });

  it("wraps around from first to last slide", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("# Slide 2")).toBeTruthy();
  });

  it("shows slide number indicator", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2\n\n---\n\n# Slide 3";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("1 / 3")).toBeTruthy();
  });

  it("updates slide number on navigation", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("2 / 2")).toBeTruthy();
  });

  it("shows empty state message for empty content", () => {
    render(<PresentMode content="" theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("No content to present")).toBeTruthy();
  });

  it("navigates to first slide on Home key", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2\n\n---\n\n# Slide 3";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "Home" });
    expect(screen.getByText("# Slide 1")).toBeTruthy();
  });

  it("navigates to last slide on End key", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2\n\n---\n\n# Slide 3";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByText("# Slide 3")).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/PresentMode.test.tsx`
Expected: FAIL — module not found errors

- [ ] **Step 3: Write the PresentMode component**

```typescript
// src/components/PresentMode.tsx
import { useState, useEffect, useCallback, useRef } from "react";
import { parseSlides, type Slide } from "../lib/present";
import { markdownToHtml } from "../lib/markdown";

interface PresentModeProps {
  content: string;
  theme: "light" | "green";
  onExit: () => void;
}

export function PresentMode({ content, theme, onExit }: PresentModeProps) {
  const [slides] = useState<Slide[]>(() => parseSlides(content));
  const [currentSlide, setCurrentSlide] = useState(0);
  const [transitionDirection, setTransitionDirection] = useState<"left" | "right" | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showSlideNumber, setShowSlideNumber] = useState(true);
  const slideNumberTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalSlides = slides.length;

  // Request fullscreen on mount
  useEffect(() => {
    const el = containerRef.current;
    if (el && document.fullscreenEnabled) {
      el.requestFullscreen().catch(() => {
        // Fullscreen may be denied — overlay still works
      });
    }
  }, []);

  // Exit fullscreen on unmount
  useEffect(() => {
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // Show slide number briefly on mount and on slide change
  useEffect(() => {
    setShowSlideNumber(true);
    if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    slideNumberTimerRef.current = setTimeout(() => setShowSlideNumber(false), 3000);
    return () => {
      if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    };
  }, [currentSlide]);

  const goToSlide = useCallback(
    (index: number, direction: "left" | "right") => {
      if (isTransitioning) return;
      // Wrap around
      const total = slides.length;
      const target = ((index % total) + total) % total;
      if (target === currentSlide) return;
      setTransitionDirection(direction);
      setIsTransitioning(true);
      setCurrentSlide(target);
      setTimeout(() => {
        setIsTransitioning(false);
        setTransitionDirection(null);
      }, 300);
    },
    [currentSlide, isTransitioning, slides.length],
  );

  const nextSlide = useCallback(() => {
    goToSlide(currentSlide + 1, "left");
  }, [currentSlide, goToSlide]);

  const prevSlide = useCallback(() => {
    goToSlide(currentSlide - 1, "right");
  }, [currentSlide, goToSlide]);

  // Keyboard handler
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
          e.preventDefault();
          nextSlide();
          break;
        case "ArrowLeft":
        case "ArrowUp":
          e.preventDefault();
          prevSlide();
          break;
        case "Home":
          e.preventDefault();
          goToSlide(0, "left");
          break;
        case "End":
          e.preventDefault();
          goToSlide(slides.length - 1, "right");
          break;
        case "Escape":
          e.preventDefault();
          onExit();
          break;
        default:
          // Cmd+Shift+P to exit
          if (e.key === "p" && e.metaKey && e.shiftKey) {
            e.preventDefault();
            onExit();
          }
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [nextSlide, prevSlide, goToSlide, slides.length, onExit]);

  // Empty state
  if (totalSlides === 0) {
    return (
      <div
        ref={containerRef}
        className="fixed inset-0 z-50 flex items-center justify-center"
        style={{ backgroundColor: "var(--bg, #ffffff)" }}
      >
        <div className="text-center">
          <p className="text-2xl mb-4" style={{ color: "var(--text-muted, #888)" }}>
            No content to present
          </p>
          <button
            onClick={onExit}
            className="px-6 py-2 rounded-lg text-sm"
            style={{
              backgroundColor: "var(--accent, #3b82f6)",
              color: "#fff",
            }}
          >
            Exit
          </button>
        </div>
      </div>
    );
  }

  const slide = slides[currentSlide];
  const html = markdownToHtml(slide.markdown);

  // Determine slide transform based on transition direction
  const getSlideTransform = (slideIndex: number): string => {
    if (!isTransitioning || transitionDirection === null) {
      return slideIndex === currentSlide ? "translateX(0)" : "translateX(100%)";
    }
    if (slideIndex === currentSlide) {
      return "translateX(0)";
    }
    if (transitionDirection === "left") {
      // Previous slide goes left
      if (slideIndex === currentSlide - 1 || (currentSlide === 0 && slideIndex === totalSlides - 1)) {
        return "translateX(-100%)";
      }
    } else {
      // Next slide goes right
      if (slideIndex === currentSlide + 1 || (currentSlide === totalSlides - 1 && slideIndex === 0)) {
        return "translateX(100%)";
      }
    }
    return "translateX(100%)";
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: "var(--bg, #ffffff)" }}
    >
      {/* Slide container — 16:9 aspect ratio */}
      <div
        className="relative"
        style={{
          width: "90vw",
          maxWidth: "1280px",
          aspectRatio: "16 / 9",
          maxHeight: "90vh",
        }}
      >
        {/* Slide content */}
        <div
          className="absolute inset-0 flex flex-col"
          style={{
            transform: getSlideTransform(currentSlide),
            transition: isTransitioning ? "transform 0.3s ease" : "none",
          }}
        >
          <div
            className="flex-1 overflow-y-auto px-16 py-12"
            style={{ color: "var(--text, #1a1a1a)" }}
          >
            <div
              className="prose max-w-none"
              style={{ fontSize: "1.3rem", lineHeight: "1.6" }}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </div>
        </div>

        {/* Slide number indicator */}
        <div
          className="absolute bottom-4 right-6 text-sm transition-opacity duration-500"
          style={{
            color: "var(--text-muted, #888)",
            opacity: showSlideNumber ? 0.6 : 0,
          }}
        >
          {currentSlide + 1} / {totalSlides}
        </div>

        {/* Scroll indicator gradient for long slides */}
        <div
          className="absolute bottom-0 left-0 right-0 h-16 pointer-events-none"
          style={{
            background: "linear-gradient(transparent, var(--bg, #ffffff))",
          }}
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/PresentMode.test.tsx`
Expected: PASS — all tests pass

- [ ] **Step 5: Commit**

```bash
git add src/components/PresentMode.tsx src/components/PresentMode.test.tsx
git commit -m "feat: add PresentMode component with slide navigation and transitions"
```

---

### Task 3: Wire Up Present Mode in App.tsx

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add presentMode state and import PresentMode**

Add import at the top of `src/App.tsx`:
```typescript
import { PresentMode } from "./components/PresentMode";
```

Add state near the other state declarations (around line 30):
```typescript
const [presentMode, setPresentMode] = useState(false);
```

- [ ] **Step 2: Add keyboard shortcut for Cmd+Shift+P**

In the keyboard shortcuts `useEffect` in `App.tsx`, add before the formatting shortcuts block (around line 150):
```typescript
else if (mod && e.shiftKey && e.key === "P") {
  e.preventDefault();
  setPresentMode(true);
}
```

- [ ] **Step 3: Add menu event listener for present mode**

In the menu event listeners `useEffect` in `App.tsx`, add inside the `setup()` function (around line 200):
```typescript
let unlistenPresent: UnlistenFn | undefined;
// ...inside setup():
unlistenPresent = await listen("menu-present", () => setPresentMode(true));
// ...in cleanup:
unlistenPresent?.();
```

- [ ] **Step 4: Render PresentMode in the return statement**

Add before the closing `</div>` of the root div (before the error toast):
```tsx
{presentMode && (
  <PresentMode
    content={fileState.content}
    theme={theme}
    onExit={() => setPresentMode(false)}
  />
)}
```

- [ ] **Step 5: Run existing tests to verify nothing broke**

Run: `npx vitest run`
Expected: PASS — all existing tests still pass

- [ ] **Step 6: Commit**

```bash
git add src/App.tsx
git commit -m "feat: wire up present mode in App with keyboard shortcut and menu event"
```

---

### Task 4: Add Present Button to TitleBar

**Files:**
- Modify: `src/components/TitleBar.tsx`

- [ ] **Step 1: Add present button to the toolbar**

Find the toolbar buttons section in `TitleBar.tsx` (the left side with New, Open, Save buttons). Add a present button after the export button:

```tsx
<button
  onClick={onPresent}
  className="toolbar-btn"
  title="Present (⌘⇧P)"
  aria-label="Present"
>
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
</button>
```

- [ ] **Step 2: Add onPresent prop to TitleBar interface**

Update the `TitleBarProps` interface to include `onPresent`:
```typescript
interface TitleBarProps {
  // ...existing props...
  onPresent: () => void;
}
```

- [ ] **Step 3: Pass onPresent from App.tsx**

In `App.tsx`, add `onPresent={() => setPresentMode(true)}` to the `<TitleBar>` component.

- [ ] **Step 4: Run tests to verify**

Run: `npx vitest run src/components/TitleBar.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/TitleBar.tsx src/App.tsx
git commit -m "feat: add present button to TitleBar toolbar"
```

---

### Task 5: Add macOS Menu Bar Item (Optional)

**Files:**
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add "Present" menu item under View menu**

In `src-tauri/src/lib.rs`, find the View submenu setup and add a "Present" item:

```rust
.submenu(Submenu::new("View", true)
    .item(&MenuItem::new("Toggle Sidebar", true, None::<&str>).id("toggle-sidebar"))
    .item(&MenuItem::new("Toggle Source Mode", true, None::<&str>).id("toggle-source"))
    .item(&MenuItem::new("Present", true, Some("CmdOrCtrl+Shift+P")).id("present"))
)
```

- [ ] **Step 2: Add menu event handler**

In the menu event handler, add a case for the "present" menu item:

```rust
"present" => {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("menu-present", ());
    }
}
```

- [ ] **Step 3: Verify Tauri builds**

Run: `cd src-tauri && cargo check`
Expected: PASS — no compilation errors

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat: add Present menu item to macOS View menu"
```

---

### Task 6: Integration Test — Present Mode E2E

**Files:**
- Create: `e2e/present-mode.spec.ts`

- [ ] **Step 1: Write the E2E test**

```typescript
// e2e/present-mode.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Present Mode", () => {
  test("enters and exits presentation mode", async ({ page }) => {
    await page.goto("/");
    // Type some content with slide separators
    await page.keyboard.type("# Slide 1\n\nContent\n\n---\n\n# Slide 2\n\nMore content");
    // Press Cmd+Shift+P to enter present mode
    await page.keyboard.press("Meta+Shift+P");
    // Should see the first slide
    await expect(page.locator("text=Slide 1")).toBeVisible();
    // Navigate to next slide
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("text=Slide 2")).toBeVisible();
    // Exit with Escape
    await page.keyboard.press("Escape");
    // Should be back in editor
    await expect(page.locator(".ProseMirror")).toBeVisible();
  });
});
```

- [ ] **Step 2: Run the E2E test**

Run: `npx playwright test e2e/present-mode.spec.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add e2e/present-mode.spec.ts
git commit -m "test: add E2E test for present mode entry, navigation, and exit"
```
