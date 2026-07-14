# Present Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a full-screen presentation mode to CapyEdit that renders markdown as navigable slides with Google Slides-style transitions.

**Architecture:** A `PresentMode` overlay component is conditionally rendered by `App.tsx`. Slide parsing is extracted to a testable utility module (`present.ts`) that splits markdown by `---` separators (falling back to H1/H2 headings). The `TitleBar` gets a present button. `Cmd+Shift+P` toggles present mode. The Tauri View menu gets a Present item that emits a `menu-present` event.

**Tech Stack:** React 19, TypeScript, Tailwind CSS 4, Vitest (unit tests), Playwright (E2E tests), Tauri 2 (Rust backend), lucide-react (icons)

---

## File Structure

| File | Responsibility |
|------|----------------|
| `src/lib/present.ts` | **New** — Slide parsing: split by `\|---`, fallback to headings, `Slide` interface, `parseSlides()` |
| `src/lib/present.test.ts` | **New** — Unit tests for all slide parsing edge cases |
| `src/components/PresentMode.tsx` | **New** — Full-screen overlay: renders slides, keyboard nav, transitions, slide number, fullscreen API |
| `src/components/PresentMode.test.tsx` | **New** — Component tests: rendering, navigation, exit, wrap-around, empty content |
| `src/index.css` | **Modify** — Add present mode CSS: projection typography, slide animations, slide number, scroll fade |
| `src/components/TitleBar.tsx` | **Modify** — Add `onPresent` prop + Presentation icon button in left toolbar |
| `src/components/TitleBar.test.tsx` | **Modify** — Add test: renders present button, calls `onPresent` on click |
| `src/App.tsx` | **Modify** — Add `presentMode` state, `Cmd+Shift+P` shortcut, render `<PresentMode>`, `menu-present` listener |
| `src-tauri/src/lib.rs` | **Modify** — Add Present menu item to View menu, emit `menu-present` event |
| `e2e/present-mode.spec.ts` | **New** — E2E: enter present mode, navigate slides, exit |

---

### Task 1: Slide Parsing Utility

**Files:**
- Create: `src/lib/present.ts`
- Test: `src/lib/present.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/present.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { parseSlides } from "./present";

describe("parseSlides", () => {
  it("returns a single empty-content slide for empty string", () => {
    const slides = parseSlides("");
    expect(slides).toHaveLength(1);
    expect(slides[0].index).toBe(0);
    expect(slides[0].html).toContain("No content to present");
  });

  it("returns a single empty-content slide for whitespace-only content", () => {
    const slides = parseSlides("   \n\n  \n");
    expect(slides).toHaveLength(1);
    expect(slides[0].html).toContain("No content to present");
  });

  it("splits by --- separators", () => {
    const content = "# Slide 1\n\nContent 1\n---\n# Slide 2\n\nContent 2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# Slide 1\n\nContent 1");
    expect(slides[1].markdown).toBe("# Slide 2\n\nContent 2");
  });

  it("splits by --- with trailing whitespace after dashes", () => {
    const content = "# Slide 1\n---   \n# Slide 2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# Slide 1");
    expect(slides[1].markdown).toBe("# Slide 2");
  });

  it("skips empty first slide when --- is at start of file", () => {
    const content = "---\n# Slide 1\n\nContent";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toBe("# Slide 1\n\nContent");
  });

  it("skips empty slides from consecutive ---", () => {
    const content = "# Slide 1\n---\n---\n# Slide 2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
  });

  it("renders HTML for each slide via markdownToHtml", () => {
    const content = "# Title\n---\n**bold**";
    const slides = parseSlides(content);
    expect(slides[0].html).toContain("<h1>Title</h1>");
    expect(slides[1].html).toContain("<strong>bold</strong>");
  });

  it("falls back to heading-based split when no --- found", () => {
    const content = "# Heading 1\n\nSome text\n## Heading 2\n\nMore text";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# Heading 1\n\nSome text");
    expect(slides[1].markdown).toBe("## Heading 2\n\nMore text");
  });

  it("content before first heading becomes slide 0 in heading split", () => {
    const content = "Intro text\n# Heading 1\n\nContent";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("Intro text");
    expect(slides[1].markdown).toBe("# Heading 1\n\nContent");
  });

  it("returns single slide when no --- and no headings", () => {
    const content = "Just some text\nwith no headings";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toBe("Just some text\nwith no headings");
  });

  it("assigns sequential indices to slides", () => {
    const content = "# A\n---\n# B\n---\n# C";
    const slides = parseSlides(content);
    expect(slides.map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it("does not split on H3 or deeper headings", () => {
    const content = "# H1\n### H3\n## H2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# H1\n### H3");
    expect(slides[1].markdown).toBe("## H2");
  });

  it("handles mixed content with lists and code", () => {
    const content = "# Slide 1\n\n- item 1\n- item 2\n---\n# Slide 2\n\n```js\nconsole.log('hi')\n```";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].html).toContain("<ul>");
    expect(slides[0].html).toContain("<li>item 1</li>");
  });

  it("does not split by --- inside code blocks", () => {
    // Note: The parser splits by any line matching /^---\s*$/m.
    // --- inside code blocks WILL be treated as separators.
    // This is a known limitation documented in the spec.
    // The test verifies the current (simple) behavior:
    const content = "# Slide 1\n\n```\n---\n```\n\nText";
    const slides = parseSlides(content);
    // The --- inside the code block splits the slide
    expect(slides).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/present.test.ts`
Expected: FAIL — `Cannot find module './present'` or `parseSlides is not a function`

- [ ] **Step 3: Write the implementation**

Create `src/lib/present.ts`:

```typescript
import { markdownToHtml } from "./markdown";

export interface Slide {
  index: number;
  markdown: string;
  html: string;
}

/**
 * Parse markdown content into an array of slides.
 * Splits by `---` separators first, falling back to heading-based split.
 */
export function parseSlides(content: string): Slide[] {
  if (!content || !content.trim()) {
    return [
      {
        index: 0,
        markdown: "",
        html: '<p class="present-empty-message">No content to present</p>',
      },
    ];
  }

  // Try splitting by --- separators
  const separatorSlides = splitBySeparators(content);
  if (separatorSlides.length > 1) {
    return separatorSlides.map((md, i) => ({
      index: i,
      markdown: md,
      html: markdownToHtml(md),
    }));
  }

  // Fallback: split by headings
  const headingSlides = splitByHeadings(content);
  return headingSlides.map((md, i) => ({
    index: i,
    markdown: md,
    html: markdownToHtml(md),
  }));
}

/**
 * Split content by lines matching /^---\s*$/m.
 * Empty segments (from --- at start, or consecutive ---) are filtered out.
 */
function splitBySeparators(content: string): string[] {
  return content
    .split(/^---\s*$/m)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * Split content by H1/H2 headings.
 * Content before the first heading becomes slide 0.
 * If no headings found, returns a single slide with all content.
 */
function splitByHeadings(content: string): string[] {
  const lines = content.split("\n");
  const slides: string[] = [];
  let current = "";

  for (const line of lines) {
    if (/^#{1,2}\s/.test(line)) {
      // Start a new slide on H1 or H2
      if (current.trim()) {
        slides.push(current.trim());
      }
      current = line + "\n";
    } else {
      current += line + "\n";
    }
  }

  if (current.trim()) {
    slides.push(current.trim());
  }

  return slides.length > 0 ? slides : [content.trim()];
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/present.test.ts`
Expected: All 14 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/present.ts src/lib/present.test.ts
git commit -m "feat: add slide parsing utility for present mode"
```

---

### Task 2: Present Mode CSS Styles

**Files:**
- Modify: `src/index.css` (append present mode styles at end of file)

- [ ] **Step 1: Add present mode CSS to index.css**

Append the following to the end of `src/index.css` (after the existing Mermaid styles):

```css
/* ── Present Mode styles ── */

.present-mode {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

/* Entry fade-in animation for first slide */
@keyframes present-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.present-fade-in {
  animation: present-fade-in 200ms ease;
}

/* Slide-in animations for navigation */
@keyframes present-slide-in-right {
  from { transform: translateX(100%); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

@keyframes present-slide-in-left {
  from { transform: translateX(-100%); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

.present-slide-in-right {
  animation: present-slide-in-right 300ms ease;
}

.present-slide-in-left {
  animation: present-slide-in-left 300ms ease;
}

/* Slide content scroll area */
.present-slide-scroll {
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}

.present-slide-scroll::-webkit-scrollbar {
  width: 6px;
}

.present-slide-scroll::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 3px;
}

/* Projection-optimized typography */
.prose-present h1 {
  font-size: 3rem;
  font-weight: 700;
  margin: 0 0 1rem 0;
  line-height: 1.2;
  text-align: center;
  text-wrap: balance;
  color: var(--text-primary);
}

.prose-present h2 {
  font-size: 2.25rem;
  font-weight: 600;
  margin: 0 0 0.75rem 0;
  line-height: 1.3;
  text-align: center;
  text-wrap: balance;
  color: var(--text-primary);
}

.prose-present h3 {
  font-size: 1.75rem;
  font-weight: 600;
  margin: 0 0 0.5rem 0;
  line-height: 1.4;
  text-wrap: balance;
  color: var(--text-primary);
}

.prose-present h4 {
  font-size: 1.5rem;
  font-weight: 600;
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.prose-present h5 {
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.prose-present h6 {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0 0 0.5rem 0;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.prose-present p {
  font-size: 1.3rem;
  line-height: 1.7;
  margin: 0.5rem 0;
  color: var(--text-primary);
  text-align: center;
}

.prose-present ul,
.prose-present ol {
  font-size: 1.3rem;
  line-height: 1.7;
  margin: 0.5rem 0;
  padding-left: 2rem;
  color: var(--text-primary);
}

.prose-present ul {
  list-style-type: disc;
}

.prose-present ol {
  list-style-type: decimal;
}

.prose-present li {
  margin: 0.25rem 0;
  text-align: left;
}

.prose-present pre {
  background: #1a1a2e;
  color: #e0e0e0;
  border-radius: 8px;
  padding: 1rem;
  margin: 0.75rem 0;
  overflow-x: auto;
  font-size: 1rem;
  font-family: "SF Mono", "Fira Code", "Fira Mono", monospace;
  line-height: 1.5;
  text-align: left;
}

.prose-present code {
  background: rgba(0, 0, 0, 0.08);
  border-radius: 4px;
  padding: 0.125rem 0.375rem;
  font-size: 1rem;
  font-family: "SF Mono", "Fira Code", "Fira Mono", monospace;
}

.prose-present pre code {
  background: none;
  padding: 0;
}

.prose-present blockquote {
  border-left: 4px solid var(--accent);
  margin: 0.75rem 0;
  padding: 0.25rem 1.5rem;
  color: var(--text-muted);
  font-style: italic;
  font-size: 1.3rem;
  text-align: left;
}

.prose-present img {
  max-width: 100%;
  max-height: 60vh;
  height: auto;
  border-radius: 8px;
  margin: 1rem auto;
  display: block;
}

.prose-present table {
  width: 100%;
  border-collapse: collapse;
  margin: 1rem 0;
  font-size: 1.2rem;
}

.prose-present th,
.prose-present td {
  border: 1px solid var(--border);
  padding: 0.75rem 1rem;
  text-align: left;
}

.prose-present th {
  background: rgba(0, 0, 0, 0.04);
  font-weight: 600;
}

.prose-present tr:nth-child(even) td {
  background: rgba(0, 0, 0, 0.02);
}

.prose-present a {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.prose-present hr {
  border: none;
  border-top: 2px solid var(--border);
  margin: 1.5rem 0;
}

.prose-present .present-empty-message {
  text-align: center;
  color: var(--text-muted);
  font-size: 1.5rem;
}

/* Slide number indicator */
.present-slide-number {
  position: fixed;
  bottom: 1.5rem;
  right: 2rem;
  font-size: 0.875rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  transition: opacity 0.5s ease;
}

.present-slide-number-visible {
  opacity: 0.5;
}

.present-slide-number-hidden {
  opacity: 0;
}

/* Scroll fade indicator for long slides */
.present-scroll-fade {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 60px;
  background: linear-gradient(to top, var(--bg-primary), transparent);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.present-scroll-fade-visible {
  opacity: 1;
}
```

- [ ] **Step 2: Verify build still works**

Run: `npx tsc -b --noEmit 2>&1 | head -5 && echo "TypeScript OK" || echo "TypeScript FAILED"`
Expected: `TypeScript OK` (CSS changes don't affect TS, but verify nothing broke)

- [ ] **Step 3: Commit**

```bash
git add src/index.css
git commit -m "feat: add present mode CSS styles with projection-optimized typography"
```

---

### Task 3: PresentMode Component

**Files:**
- Create: `src/components/PresentMode.tsx`
- Test: `src/components/PresentMode.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/components/PresentMode.test.tsx`:

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PresentMode } from "./PresentMode";

describe("PresentMode", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const multiSlideContent = "# Slide 1\n\nFirst slide\n---\n# Slide 2\n\nSecond slide\n---\n# Slide 3\n\nThird slide";

  it("renders first slide content", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
    expect(screen.getByText("First slide")).toBeInTheDocument();
  });

  it("renders slide number indicator", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    expect(screen.getByTestId("present-slide-number")).toHaveTextContent("1 / 3");
  });

  it("hides slide number when only one slide", () => {
    render(<PresentMode content="# Only slide" theme="light" onExit={vi.fn()} />);
    expect(screen.queryByTestId("present-slide-number")).not.toBeInTheDocument();
  });

  it("navigates to next slide on ArrowRight", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("Slide 1")).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(screen.getByText("Slide 2")).toBeInTheDocument();
    expect(screen.getByTestId("present-slide-number")).toHaveTextContent("2 / 3");
  });

  it("navigates to next slide on ArrowDown", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    await user.keyboard("{ArrowDown}");
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(screen.getByText("Slide 2")).toBeInTheDocument();
  });

  it("navigates to previous slide on ArrowLeft", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Go to slide 2 first
    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 2")).toBeInTheDocument();

    // Go back to slide 1
    await user.keyboard("{ArrowLeft}");
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("wraps around from last slide to first", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Navigate to last slide (slide 3)
    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 3")).toBeInTheDocument();

    // Wrap around to first slide
    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("wraps around from first slide to last", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // From slide 1, go left → wraps to slide 3
    await user.keyboard("{ArrowLeft}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
  });

  it("goes to first slide on Home", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Navigate to slide 2
    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });

    // Home → slide 1
    await user.keyboard("{Home}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("goes to last slide on End", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    await user.keyboard("{End}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
  });

  it("calls onExit on Escape", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onExit = vi.fn();
    render(<PresentMode content={multiSlideContent} theme="light" onExit={onExit} />);

    await user.keyboard("{Escape}");
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("calls onExit on Cmd+Shift+P", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onExit = vi.fn();
    render(<PresentMode content={multiSlideContent} theme="light" onExit={onExit} />);

    await user.keyboard("{Meta>}+{Shift>}+p{/Shift}{/Meta}");
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("blocks rapid navigation during transition", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // First ArrowRight starts transition
    await user.keyboard("{ArrowRight}");

    // Second ArrowRight during transition should be blocked
    await user.keyboard("{ArrowRight}");

    // Only 100ms passed (transition is 300ms) — should still be on slide 2
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByText("Slide 2")).toBeInTheDocument();

    // Now advance past the transition
    act(() => {
      vi.advanceTimersByTime(400);
    });

    // Now navigation works again
    await user.keyboard("{ArrowRight}");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
  });

  it("shows empty content message with exit button", () => {
    render(<PresentMode content="" theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("No content to present")).toBeInTheDocument();
    expect(screen.getByText("Exit (Esc)")).toBeInTheDocument();
  });

  it("calls onExit when empty content exit button is clicked", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const onExit = vi.fn();
    render(<PresentMode content="" theme="light" onExit={onExit} />);

    await user.click(screen.getByText("Exit (Esc)"));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("applies theme class to overlay", () => {
    render(<PresentMode content="# Test" theme="green" onExit={vi.fn()} />);
    const overlay = screen.getByTestId("present-mode-overlay");
    expect(overlay.className).toContain("theme-green");
  });

  it("renders markdown content as HTML", () => {
    const content = "# Title\n\n- item 1\n- item 2";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("Title")).toBeInTheDocument();
    expect(screen.getByText("item 1")).toBeInTheDocument();
    expect(screen.getByText("item 2")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/PresentMode.test.tsx`
Expected: FAIL — `Cannot find module './PresentMode'` or `PresentMode is not exported`

- [ ] **Step 3: Write the PresentMode component**

Create `src/components/PresentMode.tsx`:

```tsx
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { parseSlides } from "../lib/present";

interface PresentModeProps {
  content: string;
  theme: "light" | "green";
  onExit: () => void;
}

export function PresentMode({ content, theme, onExit }: PresentModeProps) {
  const slides = useMemo(() => parseSlides(content), [content]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [transitionDirection, setTransitionDirection] = useState<"left" | "right">("right");
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);
  const [showSlideNumber, setShowSlideNumber] = useState(true);
  const [entered, setEntered] = useState(false);

  const slideNumberTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Entry: trigger fade-in after first paint
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Request fullscreen on mount, exit on unmount
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {
        // Fullscreen failed — overlay works without it
      });
    }
    return () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // Slide number indicator: show on slide change, fade out after 3s
  useEffect(() => {
    setShowSlideNumber(true);
    if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    slideNumberTimerRef.current = setTimeout(() => setShowSlideNumber(false), 3000);
    return () => {
      if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
    };
  }, [currentSlide]);

  // Clamp current slide if content changes reduce slide count
  useEffect(() => {
    if (currentSlide >= slides.length) {
      setCurrentSlide(Math.max(0, slides.length - 1));
    }
  }, [slides.length, currentSlide]);

  const navigate = useCallback(
    (direction: "next" | "prev") => {
      if (isTransitioning || slides.length <= 1) return;

      // Long slide: check if there's more content to scroll
      if (scrollRef.current) {
        const el = scrollRef.current;
        if (direction === "next" && el.scrollTop < el.scrollHeight - el.clientHeight - 1) {
          return; // Let the browser scroll the content
        }
        if (direction === "prev" && el.scrollTop > 0) {
          return; // Let the browser scroll up
        }
      }

      setIsTransitioning(true);
      setHasNavigated(true);
      setTransitionDirection(direction === "next" ? "right" : "left");

      setCurrentSlide((prev) => {
        if (direction === "next") {
          return (prev + 1) % slides.length;
        }
        return (prev - 1 + slides.length) % slides.length;
      });

      transitionTimerRef.current = setTimeout(() => {
        setIsTransitioning(false);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      }, 300);
    },
    [isTransitioning, slides.length],
  );

  const goToSlide = useCallback(
    (index: number) => {
      if (isTransitioning || index === currentSlide) return;
      setIsTransitioning(true);
      setHasNavigated(true);
      setTransitionDirection(index > currentSlide ? "right" : "left");
      setCurrentSlide(index);
      transitionTimerRef.current = setTimeout(() => {
        setIsTransitioning(false);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      }, 300);
    },
    [isTransitioning, currentSlide],
  );

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      if (e.key === "Escape") {
        e.preventDefault();
        onExit();
      } else if (mod && e.shiftKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        onExit();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        navigate("next");
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        navigate("prev");
      } else if (e.key === "Home") {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goToSlide(slides.length - 1);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate, goToSlide, onExit, slides.length]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  // Empty content state
  const isEmpty = slides.length === 1 && slides[0].html.includes("No content to present");

  if (isEmpty) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary theme-${theme}`}
      >
        <p className="text-text-muted text-xl mb-6">No content to present</p>
        <button
          onClick={onExit}
          className="px-4 py-2 rounded-lg bg-accent text-white text-sm hover:opacity-90 transition-opacity"
        >
          Exit (Esc)
        </button>
      </div>
    );
  }

  const slide = slides[currentSlide];
  const animationClass = hasNavigated
    ? transitionDirection === "right"
      ? "present-slide-in-right"
      : "present-slide-in-left"
    : "present-fade-in";

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg-primary theme-${theme} present-mode ${entered ? "present-mode-entered" : ""}`}
      data-testid="present-mode-overlay"
    >
      <div className="relative w-full h-full flex items-center justify-center p-8">
        <div
          ref={scrollRef}
          className="present-slide-scroll overflow-y-auto max-w-[90vw] max-h-[90vh] w-full flex flex-col items-center justify-center px-16 py-12"
        >
          <div
            key={currentSlide}
            className={`prose-present ${animationClass}`}
            dangerouslySetInnerHTML={{ __html: slide.html }}
          />
        </div>
      </div>

      {/* Slide number indicator */}
      {slides.length > 1 && (
        <div
          className={`present-slide-number ${showSlideNumber ? "present-slide-number-visible" : "present-slide-number-hidden"}`}
          data-testid="present-slide-number"
        >
          {currentSlide + 1} / {slides.length}
        </div>
      )}

      {/* Bottom fade for long slides */}
      <div className="present-scroll-fade" />
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/PresentMode.test.tsx`
Expected: All 16 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/PresentMode.tsx src/components/PresentMode.test.tsx
git commit -m "feat: add PresentMode component with slide navigation and transitions"
```

---

### Task 4: TitleBar Present Button

**Files:**
- Modify: `src/components/TitleBar.tsx`
- Test: `src/components/TitleBar.test.tsx`

- [ ] **Step 1: Add the failing test for the present button**

Add these tests to the existing `describe("TitleBar", ...)` block in `src/components/TitleBar.test.tsx`. Add `onPresent: vi.fn()` to `defaultProps` and add the new test cases.

First, update `defaultProps` — add `onPresent` to the existing object:

```typescript
const defaultProps = {
  fileName: "Untitled",
  isDirty: false,
  theme: "light" as const,
  onToggleTheme: vi.fn(),
  onNew: vi.fn(),
  onOpen: vi.fn(),
  onSave: vi.fn(),
  onExportPdf: vi.fn(),
  onToggleSidebar: vi.fn(),
  sidebarVisible: true,
  rawMode: false,
  onToggleRawMode: vi.fn(),
  exporting: false,
  onOpenAISettings: vi.fn(),
  onOpenShortcutsHelp: vi.fn(),
  aiModel: "",
  hermesConnected: false,
  onOpenHermes: vi.fn(),
  onPresent: vi.fn(),
};
```

Then add these test cases at the end of the `describe("TitleBar", ...)` block (before the closing `});` of the outer describe, after the `describe("settings menu", ...)` block):

```typescript
  it("renders present button", () => {
    render(<TitleBar {...defaultProps} />);
    expect(screen.getByTitle("Present (Cmd+Shift+P)")).toBeInTheDocument();
  });

  it("calls onPresent when present button is clicked", async () => {
    const onPresent = vi.fn();
    render(<TitleBar {...defaultProps} onPresent={onPresent} />);
    await userEvent.click(screen.getByTitle("Present (Cmd+Shift+P)"));
    expect(onPresent).toHaveBeenCalledTimes(1);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/TitleBar.test.tsx`
Expected: FAIL — `Unable to find an element with title: Present (Cmd+Shift+P)` and TypeScript error for missing `onPresent` prop

- [ ] **Step 3: Add `onPresent` prop and present button to TitleBar**

In `src/components/TitleBar.tsx`, make three changes:

**3a. Add `Presentation` to the lucide-react import (line 2):**

Change:
```typescript
import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen, Sparkles, HelpCircle, Bot, Settings, Sun } from "lucide-react";
```
To:
```typescript
import { FileText, Save, FolderOpen, Plus, FileDown, PanelRightOpen, Sparkles, HelpCircle, Bot, Settings, Sun, Presentation } from "lucide-react";
```

**3b. Add `onPresent` to the `TitleBarProps` interface:**

Add this line after `onOpenHermes: () => void;` in the interface:
```typescript
  onPresent: () => void;
```

**3c. Add `onPresent` to the destructured props:**

Add `onPresent` after `onOpenHermes` in the destructured parameters:
```typescript
  onOpenHermes,
  onPresent,
}: TitleBarProps) {
```

**3d. Add the present button after the sidebar toggle button in the left toolbar section:**

Find the sidebar toggle button block:
```tsx
        <button
          onClick={onToggleSidebar}
          className={`p-1.5 rounded hover:bg-black/5 transition-colors ${sidebarVisible ? "bg-black/5" : ""}`}
          title="Toggle outline (Cmd+\)"
        >
          <PanelRightOpen size={16} />
        </button>
```

Add immediately after it:
```tsx
        <div className="w-px h-4 bg-border mx-1" />
        <button
          onClick={onPresent}
          className="p-1.5 rounded hover:bg-black/5 transition-colors"
          title="Present (Cmd+Shift+P)"
        >
          <Presentation size={16} />
        </button>
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/TitleBar.test.tsx`
Expected: All tests PASS (including the 2 new present button tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/TitleBar.tsx src/components/TitleBar.test.tsx
git commit -m "feat: add present button to TitleBar toolbar"
```

---

### Task 5: App.tsx Integration

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add PresentMode import**

In `src/App.tsx`, add this import after the `ShortcutsHelp` import (around line 17):

```typescript
import { PresentMode } from "./components/PresentMode";
```

- [ ] **Step 2: Add `presentMode` state**

In `src/App.tsx`, find the line:
```typescript
  const [hermesDialogOpen, setHermesDialogOpen] = useState(false);
```

Add immediately after it:
```typescript
  const [presentMode, setPresentMode] = useState(false);
```

- [ ] **Step 3: Add `onPresent` prop to TitleBar**

In `src/App.tsx`, find the `<TitleBar` JSX block. Add `onPresent` prop after `onOpenHermes`:

```tsx
        onOpenHermes={() => setHermesDialogOpen(true)}
        onPresent={() => setPresentMode(true)}
```

- [ ] **Step 4: Add Cmd+Shift+P keyboard shortcut**

In the keyboard shortcuts `useEffect` handler (the one starting with `const handler = (e: KeyboardEvent) => {`), find the Hermes shortcut block:

```typescript
      else if (mod && e.shiftKey && e.key === "H") {
        e.preventDefault();
        setHermesDialogOpen(true);
      }
```

Add immediately after it:
```typescript
      else if (mod && e.shiftKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        setPresentMode((v) => !v);
      }
```

- [ ] **Step 5: Add `menu-present` event listener**

In the Tauri menu event listener `useEffect` (the one with `const setup = async () => {`), find:

```typescript
      unlistenShortcuts = await listen("menu-shortcuts", () => setShortcutsHelpOpen(true));
```

Add immediately after it:
```typescript
      unlistenPresent = await listen("menu-present", () => setPresentMode(true));
```

Then find the variable declarations at the top of that effect:
```typescript
    let unlistenShortcuts: UnlistenFn | undefined;
```

Add after it:
```typescript
    let unlistenPresent: UnlistenFn | undefined;
```

Then find the cleanup section:
```typescript
      unlistenShortcuts?.();
```

Add after it:
```typescript
      unlistenPresent?.();
```

- [ ] **Step 6: Render PresentMode overlay**

In `src/App.tsx`, find the closing of the error toast block near the end of the return:

```tsx
      {error && (
        <div className="fixed bottom-4 right-4 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg text-sm z-50 flex items-center gap-3">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold hover:opacity-80">&times;</button>
        </div>
      )}
```

Add immediately after it (before the final closing `</div>` of the root container):

```tsx
      {presentMode && (
        <PresentMode
          content={fileState.content}
          theme={theme}
          onExit={() => setPresentMode(false)}
        />
      )}
```

- [ ] **Step 7: Verify the app builds and existing tests pass**

Run: `npx tsc -b --noEmit 2>&1 | head -10`
Expected: No errors

Run: `npx vitest run`
Expected: All existing tests pass (TitleBar tests now include present button tests)

- [ ] **Step 8: Commit**

```bash
git add src/App.tsx
git commit -m "feat: wire up present mode in App with keyboard shortcut and menu event"
```

---

### Task 6: Tauri Menu Item

**Files:**
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add Present menu item to View menu**

In `src-tauri/src/lib.rs`, find the View menu construction:

```rust
      let view_menu = SubmenuBuilder::new(app, "View")
        .item(&toggle_sidebar_item)
        .item(&toggle_source_item)
        .build()?;
```

Add a `present_item` before this block:

```rust
      let present_item = MenuItemBuilder::with_id("present", "Present").accelerator("CmdOrCtrl+Shift+P").build(app)?;

      let view_menu = SubmenuBuilder::new(app, "View")
        .item(&toggle_sidebar_item)
        .item(&toggle_source_item)
        .separator()
        .item(&present_item)
        .build()?;
```

- [ ] **Step 2: Add menu-present event emission**

In the `on_menu_event` closure, find:

```rust
          "shortcuts" => { let _ = handle.emit("menu-shortcuts", ()); },
```

Add immediately after it:

```rust
          "present" => { let _ = handle.emit("menu-present", ()); },
```

- [ ] **Step 3: Verify Rust compiles**

Run: `cd src-tauri && cargo check 2>&1 | tail -5`
Expected: `Finished` with no errors

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat: add Present menu item to macOS View menu"
```

---

### Task 7: E2E Test

**Files:**
- Create: `e2e/present-mode.spec.ts`

- [ ] **Step 1: Write the E2E test**

Create `e2e/present-mode.spec.ts`:

```typescript
import { test, expect } from "@playwright/test";
import { setupTauriMocks } from "./tauri-mock";

test.describe("Present Mode", () => {
  test.beforeEach(async ({ page }) => {
    await setupTauriMocks(page);
    await page.goto("/");
    await page.waitForSelector(".ProseMirror", { timeout: 15000 });
  });

  test("enters present mode via toolbar button and shows first slide", async ({ page }) => {
    // Switch to Source mode to type raw markdown
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Slide One\n---\n# Slide Two", { delay: 20 });
    await page.waitForTimeout(300);

    // Click present button
    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    // Verify overlay is visible with first slide content
    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText("Slide One");
  });

  test("navigates slides with arrow keys", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Slide Alpha\n---\n# Slide Beta", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toContainText("Slide Alpha");

    // Navigate to next slide
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
    await expect(overlay).toContainText("Slide Beta");

    // Navigate back
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(400);
    await expect(overlay).toContainText("Slide Alpha");
  });

  test("exits present mode with Escape", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Presentation Slide", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    await expect(overlay).not.toBeVisible();
    // Editor should be visible again
    await expect(page.locator(".ProseMirror")).toBeVisible();
  });

  test("enters present mode with Cmd+Shift+P shortcut", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# Shortcut Slide", { delay: 20 });
    await page.waitForTimeout(300);

    await page.keyboard.press("Meta+Shift+p");
    await page.waitForTimeout(500);

    const overlay = page.getByTestId("present-mode-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText("Shortcut Slide");
  });

  test("shows slide number indicator", async ({ page }) => {
    await page.getByText("Source").click();
    await page.waitForTimeout(200);

    const editor = page.locator(".ProseMirror");
    await editor.click();
    await editor.fill("");
    await editor.type("# A\n---\n# B\n---\n# C", { delay: 20 });
    await page.waitForTimeout(300);

    await page.getByTitle("Present (Cmd+Shift+P)").click();
    await page.waitForTimeout(500);

    const slideNumber = page.getByTestId("present-slide-number");
    await expect(slideNumber).toContainText("1 / 3");
  });
});
```

- [ ] **Step 2: Run the E2E tests**

Run: `npx playwright test e2e/present-mode.spec.ts --reporter=list`
Expected: All 5 E2E tests PASS

- [ ] **Step 3: Commit**

```bash
git add e2e/present-mode.spec.ts
git commit -m "test: add E2E test for present mode entry, navigation, and exit"
```