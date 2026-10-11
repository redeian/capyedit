import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import App from "./App";
import { skyrimAudioEngine } from "./lib/skyrimAudio";

beforeAll(() => {
  // jsdom lacks getClientRects; ProseMirror needs it for scrollToSelection
  // when a cursor selection is placed.
  Object.defineProperty(window.HTMLElement.prototype, "getClientRects", {
    configurable: true,
    value: () => [{ width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }],
  });

  vi.spyOn(globalThis, "fetch").mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify({ models: [] }), { status: 200 }))
  );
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
  it("enters zen mode via TitleBar button, plays entry chime, renders Skyrim compass & HUD, and exits on Esc with swoosh", async () => {
    const chimeSpy = vi.spyOn(skyrimAudioEngine, "playEnterChime");
    const swooshSpy = vi.spyOn(skyrimAudioEngine, "playExitSwoosh");

    const { container } = render(<App />);

    // Initially not in zen mode
    expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("skyrim-compass-hud")).not.toBeInTheDocument();
    expect(screen.queryByTestId("skyrim-hud-bar")).not.toBeInTheDocument();
    expect(container.querySelector(".zen-mode-layout")).not.toBeInTheDocument();

    // Click Zen mode button
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);

    expect(chimeSpy).toHaveBeenCalled();
    expect(screen.getByTestId("zen-mode-exit-btn")).toBeInTheDocument();
    expect(screen.getByTestId("zen-settings-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("skyrim-compass-hud")).toBeInTheDocument();
    expect(screen.getByTestId("skyrim-hud-bar")).toHaveClass("opacity-0");
    expect(container.querySelector(".zen-mode-layout")).toBeInTheDocument();

    // Trigger mouse move to ensure top actions and HUD are visible
    fireEvent.mouseMove(container.querySelector(".zen-mode-layout")!);

    // Clicking Settings toggle makes the Skyrim HUD bar visible
    const settingsToggle = screen.getByTestId("zen-settings-toggle");
    fireEvent.click(settingsToggle);
    expect(screen.getByTestId("skyrim-hud-bar")).toHaveClass("opacity-100");

    // Clicking Settings toggle again hides it
    fireEvent.click(settingsToggle);
    expect(screen.getByTestId("skyrim-hud-bar")).toHaveClass("opacity-0");

    // Trigger Esc
    fireEvent.keyDown(window, { key: "Escape" });
    expect(swooshSpy).toHaveBeenCalled();
    expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("zen-settings-toggle")).not.toBeInTheDocument();
    expect(screen.queryByTestId("skyrim-compass-hud")).not.toBeInTheDocument();
    expect(container.querySelector(".zen-mode-layout")).not.toBeInTheDocument();
  });

  it("toggles zen mode via TitleBar button and exits via floating exit button", async () => {
    const swooshSpy = vi.spyOn(skyrimAudioEngine, "playExitSwoosh");
    render(<App />);

    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    expect(screen.getByTestId("zen-mode-exit-btn")).toBeInTheDocument();

    const exitBtn = screen.getByTestId("zen-mode-exit-btn");
    fireEvent.click(exitBtn);
    expect(swooshSpy).toHaveBeenCalled();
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

  it("shows top actions on mouse move in zen mode and fades after timeout", async () => {
    vi.useFakeTimers();
    render(<App />);

    // Enter Zen mode
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    const exitBtn = screen.getByTestId("zen-mode-exit-btn");
    const settingsToggle = screen.getByTestId("zen-settings-toggle");
    const compass = screen.getByTestId("skyrim-compass-hud");
    const topActions = exitBtn.closest(".zen-top-actions")!;
    expect(exitBtn).toBeInTheDocument();
    expect(settingsToggle).toBeInTheDocument();
    expect(compass).toBeInTheDocument();

    // Trigger mouse move on zen layout
    const zenLayout = screen.getByTestId("zen-mode-layout");
    fireEvent.mouseMove(zenLayout);
    expect(topActions.className).toContain("opacity-100");
    expect(compass.className).toContain("opacity-100");

    // Advance timer by 2500ms
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(topActions.className).toContain("opacity-0");
    expect(compass.className).toContain("opacity-0");

    vi.useRealTimers();
  });

  it("renders Skyrim HUD controls for scene, soundscape, typing, and adjustments", async () => {
    render(<App />);

    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);

    expect(screen.getByTestId("skyrim-scene-btn")).toBeInTheDocument();
    expect(screen.getByTestId("skyrim-soundscape-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("skyrim-typing-toggle")).toBeInTheDocument();
    expect(screen.getByText(/Adjust/i)).toBeInTheDocument();

    // Cycle scene
    const sceneBtn = screen.getByTestId("skyrim-scene-btn");
    const initialText = sceneBtn.textContent;
    fireEvent.click(sceneBtn);
    expect(sceneBtn.textContent).not.toEqual(initialText);
  });

  it("does not play wind-like ambient noise in Zen mode when music is disabled", async () => {
    const { ambientEngine } = await import("./lib/ambientSound");
    const ambientStartSpy = vi.spyOn(ambientEngine, "start");

    render(<App />);

    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);

    // Entering Zen mode should never trigger procedural ambient noise
    expect(ambientStartSpy).not.toHaveBeenCalled();
  });
});

describe("AI Chat Sidebar integration", () => {
  beforeEach(() => {
    localStorage.clear();
    if (!window.HTMLElement.prototype.scrollIntoView) {
      window.HTMLElement.prototype.scrollIntoView = vi.fn();
    }
  });

  it("toggles AI chat sidebar via TitleBar button and persists state to localStorage", async () => {
    render(<App />);

    // Initially hidden
    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();

    // Click TitleBar AI Assistant button
    const aiBtn = screen.getByTitle("AI Assistant (Cmd+J)");
    fireEvent.click(aiBtn);

    expect(screen.getByTestId("ai-chat-sidebar-container")).toBeInTheDocument();
    expect(localStorage.getItem("capyedit_ai_panel_visible")).toBe("true");

    // Click again to toggle off
    fireEvent.click(aiBtn);
    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();
    expect(localStorage.getItem("capyedit_ai_panel_visible")).toBe("false");
  });

  it("toggles AI chat sidebar via keyboard shortcuts (Cmd+J, Ctrl+J, Cmd+Shift+/)", async () => {
    render(<App />);

    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();

    // Toggle on with Cmd+J
    fireEvent.keyDown(window, { key: "j", metaKey: true });
    expect(screen.getByTestId("ai-chat-sidebar-container")).toBeInTheDocument();

    // Toggle off with Cmd+J
    fireEvent.keyDown(window, { key: "j", metaKey: true });
    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();

    // Toggle on with Ctrl+J
    fireEvent.keyDown(window, { key: "j", ctrlKey: true });
    expect(screen.getByTestId("ai-chat-sidebar-container")).toBeInTheDocument();

    // Toggle off with Cmd+Shift+/
    fireEvent.keyDown(window, { key: "/", metaKey: true, shiftKey: true });
    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();
  });

  it("renders ai-chat-sidebar-container on the right side of the workspace when aiPanelVisible is true", () => {
    localStorage.setItem("capyedit_ai_panel_visible", "true");
    render(<App />);

    const container = screen.getByTestId("ai-chat-sidebar-container");
    expect(container).toBeInTheDocument();
    expect(container.tagName.toLowerCase()).toBe("aside");
    expect(container.className).toContain("w-80");
    expect(container.className).toContain("border-l");
  });

  it("hides AIChatSidebar when Zen Mode is entered and restores it when exiting Zen Mode", async () => {
    localStorage.setItem("capyedit_ai_panel_visible", "true");
    render(<App />);

    // Initially visible
    expect(screen.getByTestId("ai-chat-sidebar-container")).toBeInTheDocument();

    // Enter Zen Mode
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);

    // AI sidebar should be hidden in Zen Mode
    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();

    // Exit Zen Mode with Escape
    fireEvent.keyDown(window, { key: "Escape" });

    // AI sidebar should be restored
    expect(screen.getByTestId("ai-chat-sidebar-container")).toBeInTheDocument();
  });

  it("renders inserted markdown as rich formatted nodes in the editor", async () => {
    localStorage.setItem("capyedit_ai_panel_visible", "true");
    localStorage.setItem(
      "capyedit_ai_chat_history_v1",
      JSON.stringify([
        {
          id: "msg-1",
          role: "assistant",
          content: "## Generated Heading\n- Item 1\n- Item 2",
          backend: "ollama",
          model: "llama3",
          timestamp: Date.now(),
        },
      ])
    );

    render(<App />);

    // Click "Insert" button on assistant message
    const insertBtn = screen.getByTitle("Insert at cursor");
    fireEvent.click(insertBtn);

    // Verify rich rendered nodes exist inside the ProseMirror editor
    const editable = document.querySelector(".ProseMirror");
    expect(editable).toBeInTheDocument();
    expect(editable?.querySelector("h2")).toHaveTextContent("Generated Heading");
    expect(editable?.querySelectorAll("li").length).toBe(2);
  });
});

describe("StatusBar and Zoom Integration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders status bar in normal mode with document stats and zoom controls", () => {
    render(<App />);

    expect(screen.getByTestId("status-bar")).toBeInTheDocument();
    expect(screen.getByTestId("status-bar-stats")).toBeInTheDocument();
    expect(screen.getByTestId("zoom-slider")).toBeInTheDocument();
    expect(screen.getByTestId("zoom-reset-btn")).toHaveTextContent("100%");
  });

  it("hides status bar in Zen mode and restores it on exit", () => {
    render(<App />);

    expect(screen.getByTestId("status-bar")).toBeInTheDocument();

    // Enter Zen Mode
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);

    expect(screen.queryByTestId("status-bar")).not.toBeInTheDocument();

    // Exit Zen Mode
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("status-bar")).toBeInTheDocument();
  });

  it("zooms in, out, and resets via keyboard shortcuts", () => {
    render(<App />);

    const resetBtn = screen.getByTestId("zoom-reset-btn");
    expect(resetBtn).toHaveTextContent("100%");

    // Cmd + = zooms in
    fireEvent.keyDown(window, { key: "=", metaKey: true });
    expect(resetBtn).toHaveTextContent("110%");

    // Cmd + + also zooms in
    fireEvent.keyDown(window, { key: "+", metaKey: true });
    expect(resetBtn).toHaveTextContent("120%");

    // TipTap wrapper receives scaled zoom style
    const zoomWrapper = screen.getByTestId("tiptap-zoom-wrapper");
    expect(zoomWrapper.style.zoom).toBe("1.2");

    // Cmd + - zooms out
    fireEvent.keyDown(window, { key: "-", metaKey: true });
    expect(resetBtn).toHaveTextContent("110%");
    expect(zoomWrapper.style.zoom).toBe("1.1");

    // Cmd + 0 resets zoom to 100%
    fireEvent.keyDown(window, { key: "0", metaKey: true });
    expect(resetBtn).toHaveTextContent("100%");
    expect(zoomWrapper.style.zoom).toBe("1");
  });

  it("respects showStatusBar setting from localStorage", () => {
    localStorage.setItem("capyedit-show-status-bar", "false");
    render(<App />);

    // Hidden initially due to stored setting
    expect(screen.queryByTestId("status-bar")).not.toBeInTheDocument();
  });
});


