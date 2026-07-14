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

  it("wraps around from last slide to first", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowRight");
    pressKey("ArrowRight");
    expect(screen.getByText("Slide 3")).toBeInTheDocument();

    pressKey("ArrowRight");
    expect(screen.getByText("Slide 1")).toBeInTheDocument();
  });

  it("wraps around from first slide to last", () => {
    render(<PresentMode content={multiSlideContent} theme="light" onExit={vi.fn()} />);
    pressKey("ArrowLeft");
    expect(screen.getByText("Slide 3")).toBeInTheDocument();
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
});
