import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { PresentMode } from "./PresentMode";

// Mock the markdown converter
vi.mock("../lib/markdown", () => ({
  markdownToHtml: (md: string) => `<div>${md}</div>`,
}));

// Mock Fullscreen API
beforeEach(() => {
  HTMLDivElement.prototype.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(document, "fullscreenEnabled", { value: true, configurable: true });
  Object.defineProperty(document, "fullscreenElement", { value: null, configurable: true });
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// Helper: advance past the transition timeout
function advanceTransition() {
  act(() => { vi.advanceTimersByTime(300); });
}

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
    advanceTransition();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    advanceTransition();
    expect(screen.getByText("# Slide 3")).toBeTruthy();
    // Go back to slide 2
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    advanceTransition();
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
    advanceTransition();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    advanceTransition();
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
    advanceTransition();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    advanceTransition();
    fireEvent.keyDown(window, { key: "Home" });
    advanceTransition();
    expect(screen.getByText("# Slide 1")).toBeTruthy();
  });

  it("navigates to last slide on End key", () => {
    const content = "# Slide 1\n\n---\n\n# Slide 2\n\n---\n\n# Slide 3";
    render(<PresentMode content={content} theme="light" onExit={vi.fn()} />);
    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByText("# Slide 3")).toBeTruthy();
  });
});
