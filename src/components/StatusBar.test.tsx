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

  it("renders transparent footer so .dia-chrome-backdrop ambient glow flows seamlessly", () => {
    render(
      <StatusBar
        content="Test"
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
      />
    );

    const footer = screen.getByTestId("status-bar");
    expect(footer).toHaveClass("bg-transparent");
    expect(footer).not.toHaveClass("bg-bg-chrome");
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
