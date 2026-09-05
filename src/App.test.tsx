import { describe, it, expect, beforeAll, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import App from "./App";

beforeAll(() => {
  // jsdom lacks getClientRects; ProseMirror needs it for scrollToSelection
  // when a cursor selection is placed.
  Object.defineProperty(window.HTMLElement.prototype, "getClientRects", {
    configurable: true,
    value: () => [{ width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }],
  });
});

// The raw source editor carries `font-mono`; the rich WYSIWYG editor does not.
const inMarkdownEditor = (): boolean => {
  const editable = document.querySelector<HTMLElement>(".ProseMirror");
  return editable ? !editable.className.includes("font-mono") : false;
};

describe("App mode toggle (Cmd+Shift+M)", () => {
  it("toggles WYSIWYG ↔ source on a default (Untitled/markdown) document", async () => {
    render(<App />);

    // Untitled defaults to the rich WYSIWYG editor.
    expect(inMarkdownEditor()).toBe(true);

    // Toggle to source mode.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(false));

    // Toggle back to WYSIWYG.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(true));
  });
});

describe("Zen Mode", () => {
  it("enters zen mode via TitleBar button and exits on Esc", async () => {
    const { container } = render(<App />);

    // Initially not in zen mode
    expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
    expect(container.querySelector(".zen-mode-layout")).not.toBeInTheDocument();

    // Click Zen mode button
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    expect(screen.getByTestId("zen-mode-exit-btn")).toBeInTheDocument();
    expect(container.querySelector(".zen-mode-layout")).toBeInTheDocument();

    // Trigger Esc
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
    expect(container.querySelector(".zen-mode-layout")).not.toBeInTheDocument();
  });

  it("toggles zen mode via TitleBar button and exits via floating exit button", async () => {
    render(<App />);

    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    expect(screen.getByTestId("zen-mode-exit-btn")).toBeInTheDocument();

    const exitBtn = screen.getByTestId("zen-mode-exit-btn");
    fireEvent.click(exitBtn);
    expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
  });

  it("syncs state on fullscreenchange when exiting via OS", async () => {
    render(<App />);

    // Enter Zen mode
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    expect(screen.getByTestId("zen-mode-exit-btn")).toBeInTheDocument();

    // Simulate OS fullscreen exit (document.fullscreenElement is null)
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      value: null,
    });
    fireEvent(document, new Event("fullscreenchange"));

    await waitFor(() => {
      expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
    });
  });

  it("shows exit button on mouse move in zen mode and fades after timeout", async () => {
    vi.useFakeTimers();
    render(<App />);

    // Enter Zen mode
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    const exitBtn = screen.getByTestId("zen-mode-exit-btn");
    expect(exitBtn).toBeInTheDocument();

    // Trigger mouse move on zen layout
    const zenLayout = screen.getByTestId("zen-mode-layout");
    fireEvent.mouseMove(zenLayout);
    expect(exitBtn.className).toContain("opacity-100");

    // Advance timer by 2500ms
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(exitBtn.className).toContain("opacity-0");

    vi.useRealTimers();
  });
});

