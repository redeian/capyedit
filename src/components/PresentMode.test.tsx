import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { PresentMode } from "./PresentMode";

describe("PresentMode", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const multiSlideContent = "# Slide 1\n\nFirst slide\n---\n# Slide 2\n\nSecond slide\n---\n# Slide 3\n\nThird slide";

  /** Helper: fire a keydown and advance past the 300ms transition */
  function pressKey(key: string, opts: { metaKey?: boolean; shiftKey?: boolean } = {}) {
    act(() => {
      fireEvent.keyDown(window, { key, ...opts });
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
  }

  /** Helper: mock scroll dimensions on the scroll container */
  function mockScrollDims(scrollHeight: number, clientHeight: number, scrollTop = 0) {
    const el = document.querySelector(".present-slide-scroll") as HTMLElement;
    if (!el) throw new Error("scroll container not found");
    Object.defineProperty(el, "scrollHeight", { value: scrollHeight, configurable: true });
    Object.defineProperty(el, "clientHeight", { value: clientHeight, configurable: true });
    Object.defineProperty(el, "scrollTop", { value: scrollTop, configurable: true, writable: true });
    return el;
  }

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

  it("navigates to next slide on ArrowRight", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowRight");
    expect(screen.getByText("Slide 2")).toBeInTheDocument();
    expect(screen.getByTestId("present-slide-number")).toHaveTextContent("2 / 3");
  });

  it("navigates to next slide on ArrowDown", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowDown");
    expect(screen.getByText("Slide 2")).toBeInTheDocument();
  });

  it("navigates to previous slide on ArrowLeft", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowRight");
    pressKey("ArrowLeft");
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("stays on last slide when pressing next at end", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowRight");
    pressKey("ArrowRight");
    expect(screen.getByText("Slide 3")).toBeInTheDocument();

    pressKey("ArrowRight");
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
  });

  it("stays on first slide when pressing previous at start", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowLeft");
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("goes to first slide on Home", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowRight");
    pressKey("Home");
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("goes to last slide on End", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("End");
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
  });

  it("calls onExit on Escape", () => {
    const onExit = vi.fn();
    render(<PresentMode content={multiSlideContent} theme="light" onExit={onExit} />);
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("calls onExit on Cmd+Shift+P", () => {
    const onExit = vi.fn();
    render(<PresentMode content={multiSlideContent} theme="light" onExit={onExit} />);
    act(() => {
      fireEvent.keyDown(window, { key: "p", metaKey: true, shiftKey: true });
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("blocks rapid navigation during transition", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // First ArrowRight starts transition — slide changes to 2
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    });
    expect(screen.getByText("Slide 2")).toBeInTheDocument();

    // Second ArrowRight during transition should be blocked — still on slide 2
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    });
    expect(screen.getByText("Slide 2")).toBeInTheDocument();
    expect(screen.queryByText("Slide 3")).not.toBeInTheDocument();

    // Advance past the transition (300ms)
    act(() => {
      vi.advanceTimersByTime(400);
    });

    // Now navigation works again
    pressKey("ArrowRight");
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
  });

  it("shows empty content message with exit button", () => {
    render(<PresentMode content="" theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("No content to present")).toBeInTheDocument();
    expect(screen.getByText("Exit (Esc)")).toBeInTheDocument();
  });

  it("calls onExit when empty content exit button is clicked", () => {
    const onExit = vi.fn();
    render(<PresentMode content="" theme="light" onExit={onExit} />);
    act(() => {
      fireEvent.click(screen.getByText("Exit (Esc)"));
    });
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

  it("renders tables in slides", () => {
    const content = "# Slide with Table\n\n| Name | Value |\n|------|-------|\n| Foo  | 42    |";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    expect(screen.getByText("Slide with Table")).toBeInTheDocument();
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Value")).toBeInTheDocument();
    expect(screen.getByText("Foo")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
  });

  // ── Long slide scrolling ──

  it("scrolls down instead of advancing when slide content overflows", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Mock: content is 2000px tall, viewport is 500px
    mockScrollDims(2000, 500, 0);

    // Press ArrowDown — should scroll, not advance
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowDown" });
    });

    // Still on slide 1 (didn't advance)
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
    expect(screen.queryByText("Slide 2")).not.toBeInTheDocument();

    // Scroll position should have increased
    const el = document.querySelector(".present-slide-scroll") as HTMLElement;
    expect(el.scrollTop).toBeGreaterThan(0);
  });

  it("advances to next slide when at bottom of long slide", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Mock: content is 2000px, viewport is 500px, already scrolled to bottom
    mockScrollDims(2000, 500, 1500);

    // Press ArrowDown — should advance now (at bottom)
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowDown" });
    });

    // Should have advanced to slide 2
    expect(screen.getByText("Slide 2")).toBeInTheDocument();
  });

  it("scrolls up instead of going to previous when not at top", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Mock: scrolled to middle
    const el = mockScrollDims(2000, 500, 800);

    // Press ArrowUp — should scroll up, not go to previous slide
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowUp" });
    });

    expect(screen.getByText("Slide 1")).toBeInTheDocument();
    expect(el.scrollTop).toBeLessThan(800);
  });

  it("stays on first slide when pressing previous at top of long slide", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Mock: at top
    mockScrollDims(2000, 500, 0);

    // Press ArrowUp — should stay on first slide (no wrap-around)
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowUp" });
    });

    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("resets scroll position after advancing to next slide", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);

    // Start at bottom of long slide
    const el = mockScrollDims(2000, 500, 1500);

    // Advance to next slide
    act(() => {
      fireEvent.keyDown(window, { key: "ArrowDown" });
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });

    // Now on slide 2 — scroll should be reset to 0
    expect(screen.getByText("Slide 2")).toBeInTheDocument();
    expect(el.scrollTop).toBe(0);
  });

  it("increases font scale with the + key", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    const overlay = document.querySelector('[data-testid="present-mode-overlay"]') as HTMLElement;
    expect(overlay.style.getPropertyValue("--present-font-scale")).toBe("1");
    act(() => {
      fireEvent.keyDown(window, { key: "+" });
    });
    expect(overlay.style.getPropertyValue("--present-font-scale")).toBe("1.1");
  });

  it("decreases font scale with the - key and clamps at the minimum", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    const overlay = document.querySelector('[data-testid="present-mode-overlay"]') as HTMLElement;
    act(() => {
      fireEvent.keyDown(window, { key: "-" });
    });
    expect(overlay.style.getPropertyValue("--present-font-scale")).toBe("0.9");
    // Press - many times to hit the floor
    for (let i = 0; i < 10; i++) {
      act(() => {
        fireEvent.keyDown(window, { key: "-" });
      });
    }
    expect(overlay.style.getPropertyValue("--present-font-scale")).toBe("0.7");
  });

  it("toggles the pointer on and off with the P key", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    expect(screen.queryByTitle("Pointer (P)")).toBeInTheDocument();
    act(() => {
      fireEvent.keyDown(window, { key: "p" });
    });
    // Move the mouse so the pointer ring appears
    act(() => {
      fireEvent.mouseMove(window, { clientX: 300, clientY: 200 });
    });
    // Pointer indicator ring appears (hollow accent circle)
    expect(document.querySelectorAll(".pointer-events-none.fixed.rounded-full.border-2").length).toBeGreaterThan(0);
    act(() => {
      fireEvent.keyDown(window, { key: "p" });
    });
    expect(document.querySelectorAll(".pointer-events-none.fixed.rounded-full.border-2").length).toBe(0);
  });

  it("shows the font-size controls when the mouse is near the bottom", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    // Enable pointer mode
    act(() => {
      fireEvent.keyDown(window, { key: "p" });
    });
    // Move the mouse into the bottom zone — the control bar should appear
    act(() => {
      fireEvent.mouseMove(document.querySelector('[data-testid="present-mode-overlay"]') as HTMLElement, {
        clientY: window.innerHeight - 20,
      });
    });
    expect(screen.getByTitle("Increase font size (+)")).toBeInTheDocument();
    expect(screen.getByTitle("Decrease font size (−)")).toBeInTheDocument();
  });

  it("hides the control bar when the mouse is away from the bottom", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    act(() => {
      fireEvent.mouseMove(document.querySelector('[data-testid="present-mode-overlay"]') as HTMLElement, {
        clientY: 100,
      });
    });
    // The control bar should be hidden (opacity 0 / pointer-events none)
    const bar = document.querySelector(".glass-pop") as HTMLElement | null;
    expect(bar).toBeTruthy();
    expect(bar!.className).toContain("pointer-events-none");
  });
});