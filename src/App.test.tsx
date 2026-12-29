import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act, cleanup } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { closeHistory } from "@tiptap/pm/history";
import { open as openDialog, confirm as confirmDialog } from "@tauri-apps/plugin-dialog";
import * as pluginFs from "@tauri-apps/plugin-fs";
import { WebviewWindow, getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import App from "./App";
import { createMemoryVirtualFsDriver } from "./lib/workspaceFs";
import { clearProfileTint } from "./lib/diaTint";

const { writeTextFile } = pluginFs;

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn().mockResolvedValue("/mock/path/test.md"),
  save: vi.fn().mockResolvedValue("/mock/path/saved.md"),
  confirm: vi.fn().mockResolvedValue(true),
}));

beforeAll(() => {
  // jsdom lacks getClientRects; ProseMirror needs it for scrollToSelection
  // and coordsAtPos when a cursor selection is placed.
  const mockRects = () => [{ width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }];
  Object.defineProperty(window.HTMLElement.prototype, "getClientRects", {
    configurable: true,
    value: mockRects,
  });
  Object.defineProperty(window.Range.prototype, "getClientRects", {
    configurable: true,
    value: mockRects,
  });
  Object.defineProperty(window.Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => ({ width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }),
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
  it("enters clean focus mode via TitleBar button without Skyrim HUD and exits on Esc", async () => {
    const { container } = render(<App />);

    // Initially not in zen mode
    expect(screen.queryByTestId("zen-mode-exit-btn")).not.toBeInTheDocument();
    expect(container.querySelector(".zen-mode-layout")).not.toBeInTheDocument();

    // Click Zen mode button
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);

    expect(screen.getByTestId("zen-mode-exit-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("skyrim-compass-hud")).not.toBeInTheDocument();
    expect(screen.queryByTestId("skyrim-hud-bar")).not.toBeInTheDocument();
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

  it("shows top-right exit action on mouse move in zen mode and fades after timeout", async () => {
    vi.useFakeTimers();
    render(<App />);

    // Enter Zen mode
    const zenBtn = screen.getByTitle(/Zen mode/i);
    fireEvent.click(zenBtn);
    const exitBtn = screen.getByTestId("zen-mode-exit-btn");
    const topActions = exitBtn.closest(".zen-top-actions")!;
    expect(exitBtn).toBeInTheDocument();

    // Trigger mouse move on zen layout
    const zenLayout = screen.getByTestId("zen-mode-layout");
    fireEvent.mouseMove(zenLayout);
    expect(topActions.className).toContain("opacity-100");

    // Advance timer by 2500ms
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(topActions.className).toContain("opacity-0");

    vi.useRealTimers();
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

  it("opens Keyboard Shortcuts on Cmd+? without toggling the AI chat sidebar", () => {
    render(<App />);

    fireEvent.keyDown(window, { key: "?", metaKey: true, shiftKey: true });
    expect(screen.getByText("Keyboard Shortcuts")).toBeInTheDocument();
    expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();
  });

  it("renders ai-chat-sidebar-container on the right side of the workspace when aiPanelVisible is true", () => {
    localStorage.setItem("capyedit_ai_panel_visible", "true");
    render(<App />);

    fireEvent.click(screen.getByTitle("Toggle sidebar (Cmd+E / Cmd+\\)"));

    const container = screen.getByTestId("ai-chat-sidebar-container");
    expect(container).toBeInTheDocument();
    expect(container.tagName.toLowerCase()).toBe("aside");
    expect(container.className).toContain("w-80");
    expect(container.className).toContain("border-l");
    expect(container).toHaveClass("liquid-glass-panel", "animate-chat-panel-in");
    expect(container).not.toHaveClass("border-border");

    const sidebars = Array.from(document.querySelectorAll("aside"));
    const leftSidebarAside = sidebars.find((el) => el !== container);
    expect(leftSidebarAside).toHaveClass("relative", "z-20");
  });

  it("animates left and right panels through opening and closing phases cleanly", () => {
    vi.useFakeTimers();
    try {
      render(<App />);

      expect(screen.queryByTestId("left-sidebar-shell")).not.toBeInTheDocument();
      expect(screen.queryByTestId("right-sidebar-shell")).not.toBeInTheDocument();

      // Open left sidebar -> opening -> open
      fireEvent.click(screen.getByTitle("Toggle sidebar (Cmd+E / Cmd+\\)"));
      expect(screen.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "opening");

      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(screen.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "open");

      // Close left sidebar -> enters closing phase, then unmounts after 260ms
      fireEvent.click(screen.getByTitle("Toggle sidebar (Cmd+E / Cmd+\\)"));
      expect(screen.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "closing");

      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(screen.queryByTestId("left-sidebar-shell")).not.toBeInTheDocument();

      // Open right AI chat panel -> opening -> open -> closing -> closed
      fireEvent.click(screen.getByTitle("AI Assistant (Cmd+J)"));
      expect(screen.getByTestId("right-sidebar-shell")).toHaveAttribute("data-phase", "opening");

      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(screen.getByTestId("right-sidebar-shell")).toHaveAttribute("data-phase", "open");

      fireEvent.click(screen.getByTitle("AI Assistant (Cmd+J)"));
      expect(screen.getByTestId("right-sidebar-shell")).toHaveAttribute("data-phase", "closing");
      expect(screen.queryByTestId("ai-chat-sidebar-container")).not.toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(screen.queryByTestId("right-sidebar-shell")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("toggles left sidebar open and closed with Cmd+E", () => {
    vi.useFakeTimers();
    try {
      render(<App />);

      expect(screen.queryByTestId("left-sidebar-shell")).not.toBeInTheDocument();

      // Cmd+E opens left sidebar
      fireEvent.keyDown(window, { key: "e", metaKey: true });
      expect(screen.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "opening");

      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(screen.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "open");

      // Cmd+E again hides left sidebar
      fireEvent.keyDown(window, { key: "e", metaKey: true });
      expect(screen.getByTestId("left-sidebar-shell")).toHaveAttribute("data-phase", "closing");

      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(screen.queryByTestId("left-sidebar-shell")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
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

function getMountedEditor(): Editor {
  const el = document.querySelector(".ProseMirror") as (HTMLElement & { editor?: Editor }) | null;
  if (!el?.editor) throw new Error("Expected mounted .ProseMirror editor");
  return el.editor;
}

describe("Undo/Redo in WYSIWYG & across mode switches", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("undoes and redoes exactly once per shortcut in WYSIWYG without double-undoing", () => {
    render(<App />);
    const ed = getMountedEditor();
    const editable = document.querySelector<HTMLElement>(".ProseMirror")!;

    act(() => {
      ed.chain().focus().insertContent("first").run();
      ed.view.dispatch(closeHistory(ed.state.tr));
      ed.chain().focus().insertContent(" second").run();
    });
    expect(editable).toHaveTextContent("first second");

    // Ctrl+Z undoes exactly one step (not two).
    fireEvent.keyDown(editable, { key: "z", ctrlKey: true });
    expect(editable).toHaveTextContent("first");

    // Meta+Z undoes the remaining step (not before it).
    fireEvent.keyDown(editable, { key: "z", metaKey: true });
    expect(editable.textContent?.trim()).toBe("");

    // Meta+Shift+Z redoes one step.
    fireEvent.keyDown(editable, { key: "z", metaKey: true, shiftKey: true });
    expect(editable).toHaveTextContent("first");

    // Ctrl+Y redoes the second step.
    fireEvent.keyDown(editable, { key: "y", ctrlKey: true });
    expect(editable).toHaveTextContent("first second");
  });

  it("preserves WYSIWYG undo history when toggling to Source mode without edits and back", async () => {
    render(<App />);
    const ed = getMountedEditor();

    act(() => {
      ed.chain().focus().insertContent("alpha").run();
      ed.view.dispatch(closeHistory(ed.state.tr));
      ed.chain().focus().insertContent(" beta").run();
    });
    expect(document.querySelector(".ProseMirror")).toHaveTextContent("alpha beta");

    // Toggle to Source mode (only one .ProseMirror exists).
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(false));
    expect(document.querySelectorAll(".ProseMirror").length).toBe(1);
    expect(document.querySelector(".ProseMirror")).toHaveTextContent("alpha beta");

    // Toggle back to Visual mode without editing in Source.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(true));
    expect(document.querySelectorAll(".ProseMirror").length).toBe(1);

    // WYSIWYG history is still intact: Cmd+Z undoes " beta", keeping "alpha".
    const editable = document.querySelector<HTMLElement>(".ProseMirror")!;
    fireEvent.keyDown(editable, { key: "z", metaKey: true });
    expect(editable).toHaveTextContent("alpha");
  });

  it("records Source edits as an isolated undo step on top of prior WYSIWYG history", async () => {
    render(<App />);
    const wysEd = getMountedEditor();

    act(() => {
      wysEd.chain().focus().insertContent("hello").run();
    });

    // Switch to Source mode and append " world".
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(false));
    const rawEd = getMountedEditor();
    act(() => {
      rawEd.chain().focus().setTextSelection(rawEd.state.doc.content.size - 1).insertContent(" world").run();
    });
    expect(document.querySelector(".ProseMirror")).toHaveTextContent("hello world");

    // Return to Visual mode.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(true));
    const editable = document.querySelector<HTMLElement>(".ProseMirror")!;
    await waitFor(() => expect(editable).toHaveTextContent("hello world"));

    // 1st Cmd+Z undoes the Source edit (" world").
    fireEvent.keyDown(editable, { key: "z", metaKey: true });
    expect(editable).toHaveTextContent("hello");

    // 2nd Cmd+Z undoes the earlier WYSIWYG edit ("hello").
    fireEvent.keyDown(editable, { key: "z", metaKey: true });
    expect(editable.textContent?.trim()).toBe("");
  });

  it("falls back to undoing/redoing prior WYSIWYG edits while still in Source mode", async () => {
    render(<App />);
    const wysEd = getMountedEditor();

    act(() => {
      wysEd.chain().focus().insertContent("visual-one").run();
      wysEd.view.dispatch(closeHistory(wysEd.state.tr));
      wysEd.chain().focus().insertContent(" visual-two").run();
    });

    // Switch to Source mode.
    fireEvent.keyDown(window, { key: "M", metaKey: true, shiftKey: true });
    await waitFor(() => expect(inMarkdownEditor()).toBe(false));
    const sourceEditable = document.querySelector<HTMLElement>(".ProseMirror")!;
    expect(sourceEditable).toHaveTextContent("visual-one visual-two");

    // Press Cmd+Z in Source (with no local Source edits) -> undoes prior WYSIWYG step.
    fireEvent.keyDown(sourceEditable, { key: "z", metaKey: true });
    await waitFor(() => expect(sourceEditable).toHaveTextContent("visual-one"));
    expect(sourceEditable.textContent).not.toContain("visual-two");

    // Redo in Source restores the cross-mode undone WYSIWYG step.
    fireEvent.keyDown(sourceEditable, { key: "z", metaKey: true, shiftKey: true });
    await waitFor(() => expect(sourceEditable).toHaveTextContent("visual-one visual-two"));
  });

  it("resets undo history when loading a file so Cmd+Z does not wipe the loaded document", async () => {
    render(<App />);
    const ed = getMountedEditor();

    act(() => {
      ed.chain().focus().insertContent("scratch text").run();
    });
    expect(document.querySelector(".ProseMirror")).toHaveTextContent("scratch text");

    // Open a file via Cmd+O (mocked open returns /mock/path/test.md with "# Mock Content\n\nThis is test content.").
    await act(async () => {
      fireEvent.keyDown(window, { key: "o", metaKey: true });
    });

    const editable = document.querySelector<HTMLElement>(".ProseMirror")!;
    await waitFor(() => {
      expect(editable).toHaveTextContent("Mock Content");
      expect(editable).toHaveTextContent("This is test content.");
    });

    // Pressing Cmd+Z immediately after file load must NOT wipe the loaded document.
    fireEvent.keyDown(editable, { key: "z", metaKey: true });
    expect(editable).toHaveTextContent("Mock Content");
    expect(editable).toHaveTextContent("This is test content.");
  });
});

describe("Dia Workspace & Theme Dial integration", () => {
  const openLeftSidebar = () => {
    fireEvent.click(screen.getByTitle("Toggle sidebar (Cmd+E / Cmd+\\)"));
  };
  beforeEach(() => {
    localStorage.clear();
    clearProfileTint();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (window as Record<string, unknown>).__TAURI_INTERNALS__;
    clearProfileTint();
  });

  it("applies active profile tint CSS variables while keeping documentElement className strictly theme-light", async () => {
    render(<App />);

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--accent")).not.toBe("");
      expect(document.documentElement.style.getPropertyValue("--dia-ambient-bg")).not.toBe("");
    });

    expect(document.documentElement.className).toBe("theme-light");
  });

  it("clicking New file (Cmd+N) creates a real note in General and opens Untitled.md in editor & ProjectTree", async () => {
    render(<App />);
    openLeftSidebar();

    // Wait for workspace bootstrap (General / Welcome)
    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
      expect(screen.getByText("Welcome")).toBeInTheDocument();
    });

    // Cold mount invariant: initial buffer stays blank Untitled until user creates/opens a note
    expect(screen.getByText("Untitled")).toBeInTheDocument();

    const newBtn = screen.getByTitle("New file (Cmd+N)");
    await act(async () => {
      fireEvent.click(newBtn);
    });

    await waitFor(() => {
      expect(screen.getByText("Untitled.md")).toBeInTheDocument();
    });

    const treeNoteBtn = screen.getByRole("button", { name: /^Untitled$/i });
    expect(treeNoteBtn).toHaveClass("bg-accent-soft", "text-accent");
  });

  it("renders ProfileBar & Theme Dial trigger in sidebar and switches tint live on Peach preset", async () => {
    render(<App />);
    openLeftSidebar();

    const dialBtn = await screen.findByRole("button", { name: "Customize profile tint" });
    fireEvent.click(dialBtn);

    const dialog = await screen.findByRole("dialog", { name: "Customize profile tint" });
    expect(dialog).toBeInTheDocument();

    const peachBtn = screen.getByRole("button", { name: "Peach" });
    fireEvent.click(peachBtn);

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--accent")).toBe("hsl(22, 84%, 46%)");
    });
    expect(document.documentElement.className).toBe("theme-light");
  });

  it("spawns a new window on Cmd+Shift+N while Cmd+N creates a workspace note", async () => {
    render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: "N", metaKey: true, shiftKey: true });
    expect(WebviewWindow).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.keyDown(window, { key: "n", metaKey: true });
    });

    await waitFor(() => {
      expect(screen.getByText("Untitled.md")).toBeInTheDocument();
    });
    expect(WebviewWindow).toHaveBeenCalledTimes(1);
  });

  it("opens workspace note, auto-saves edits after 800ms, and excludes workspace notes from external Recent tab", async () => {
    render(<App />);
    openLeftSidebar();

    const welcomeNoteBtn = await screen.findByRole("button", { name: /^Welcome$/i });
    await act(async () => {
      fireEvent.click(welcomeNoteBtn);
    });

    await waitFor(() => {
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
    });

    // Workspace notes should never appear in the external Recent drawer tab
    expect(screen.queryByRole("button", { name: /Recent/i })).not.toBeInTheDocument();

    // Edit content and verify 800ms debounced auto-save clears dirty state and persists to virtual FS
    vi.useFakeTimers();
    const ed = getMountedEditor();
    act(() => {
      ed.chain().focus().insertContent(" Auto-saved note line").run();
    });

    expect(screen.getByText("●")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(850);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.queryByText("●")).not.toBeInTheDocument();
    vi.useRealTimers();

    const storedFs = localStorage.getItem("capyedit-virtual-fs-v1") ?? "";
    expect(storedFs).toContain("Auto-saved note line");
  });

  it("wires Workspace Home Folder picker and Reset Default in Settings -> General", async () => {
    vi.mocked(openDialog).mockResolvedValueOnce("/CustomCapyHome");
    render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });

    // Open Settings via TitleBar menu -> Settings
    fireEvent.click(screen.getByTitle("Settings"));
    fireEvent.click(await screen.findByRole("button", { name: /Settings\s*⌘,/i }));

    expect(await screen.findByText("Workspace Home Folder")).toBeInTheDocument();
    expect(screen.getByText("/CapyEditHome")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Choose Folder…" }));
    });

    expect(openDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        directory: true,
        multiple: false,
        defaultPath: "/CapyEditHome",
      }),
    );

    await waitFor(() => {
      expect(screen.getByText("/CustomCapyHome")).toBeInTheDocument();
    });

    const resetBtn = screen.getByRole("button", { name: "Reset Default" });
    await act(async () => {
      fireEvent.click(resetBtn);
    });

    await waitFor(() => {
      expect(screen.getByText("/CapyEditHome")).toBeInTheDocument();
    });
  });

  it("uses dia-chrome-backdrop on root, leaves sidebar overflow unclipped, and isolates Zen Mode", async () => {
    const { container } = render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--accent")).not.toBe("");
    });

    const rootEl = container.firstElementChild as HTMLElement;
    expect(rootEl).toHaveClass("dia-chrome-backdrop");

    const sidebarAside = container.querySelector("aside");
    expect(sidebarAside).toBeInTheDocument();
    expect(sidebarAside).not.toHaveClass("overflow-hidden");

    // Zen mode still renders .zen-mode-layout cleanly while profile tint is active
    fireEvent.click(screen.getByTitle(/Zen mode/i));
    expect(container.querySelector(".zen-mode-layout")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".zen-mode-layout")).not.toBeInTheDocument();
  });

  it("moves active note across projects via pointer drag-and-drop with animate-toast-in toast, renames, and deletes cleanly", async () => {
    const { container } = render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });

    // Create a second project "Work"
    fireEvent.click(screen.getByRole("button", { name: "New project" }));
    const newProjectInput = screen.getByLabelText("New project name");
    fireEvent.change(newProjectInput, { target: { value: "Work" } });
    fireEvent.submit(newProjectInput.closest("form")!);

    await waitFor(() => {
      expect(screen.getByText("Work")).toBeInTheDocument();
    });

    // Create Untitled.md in General
    fireEvent.click(screen.getByRole("button", { name: "New note in General" }));
    await waitFor(() => {
      expect(screen.getByText("Untitled.md")).toBeInTheDocument();
    });

    // Drag Untitled from General onto Work drop target
    const noteBtn = screen.getByRole("button", { name: /^Untitled$/i });
    const workDropTarget = container.querySelector<HTMLElement>('[data-project-drop-target="Work"]')!;
    vi.spyOn(workDropTarget, "getBoundingClientRect").mockReturnValue({
      left: 10,
      top: 200,
      right: 220,
      bottom: 260,
      width: 210,
      height: 60,
      x: 10,
      y: 200,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(noteBtn, { button: 0, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(window, { clientX: 60, clientY: 220 });
    await act(async () => {
      fireEvent.pointerUp(window, { clientX: 60, clientY: 220 });
    });

    const toastText = await screen.findByText('Moved "Untitled" to Work');
    expect(toastText.closest("div")).toHaveClass("animate-toast-in");

    // Rename active note via double-click in ProjectTree
    const movedNoteBtn = screen.getByRole("button", { name: /^Untitled$/i });
    fireEvent.doubleClick(movedNoteBtn);
    const renameInput = screen.getByLabelText("Rename note Untitled");
    fireEvent.change(renameInput, { target: { value: "Sprint Plan" } });
    await act(async () => {
      fireEvent.submit(renameInput.closest("form")!);
    });

    await waitFor(() => {
      expect(screen.getByText("Sprint Plan.md")).toBeInTheDocument();
    });

    // Delete active note -> resets cleanly to blank Untitled since Work has no other notes
    fireEvent.click(screen.getByRole("button", { name: "Delete Sprint Plan" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirm delete Sprint Plan" }));
    });

    await waitFor(() => {
      expect(screen.queryByText("Sprint Plan.md")).not.toBeInTheDocument();
      expect(screen.getByText("Untitled")).toBeInTheDocument();
    });
  });

  it("flushes dirty workspace note on onCloseRequested without confirm prompt, and prompts only if flush fails", async () => {
    render(<App />);
    openLeftSidebar();

    const welcomeNoteBtn = await screen.findByRole("button", { name: /^Welcome$/i });
    await act(async () => {
      fireEvent.click(welcomeNoteBtn);
    });
    await waitFor(() => {
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
    });

    const ed = getMountedEditor();
    act(() => {
      ed.chain().focus().insertContent(" Close flush pending edit").run();
    });
    expect(screen.getByText("●")).toBeInTheDocument();

    const mockWindow = getCurrentWebviewWindow();
    const closeCalls = vi.mocked(mockWindow.onCloseRequested).mock.calls;
    const closeHandler = closeCalls[closeCalls.length - 1]?.[0];
    expect(closeHandler).toBeDefined();

    const cleanEvent = { preventDefault: vi.fn(), isPreventDefault: vi.fn(() => false) };
    await act(async () => {
      await closeHandler(cleanEvent as never);
    });

    expect(confirmDialog).not.toHaveBeenCalled();
    expect(cleanEvent.preventDefault).not.toHaveBeenCalled();
    expect(localStorage.getItem("capyedit-virtual-fs-v1") ?? "").toContain("Close flush pending edit");

    // Simulate write failure (missing parent dir in virtual FS) and verify confirm + preventDefault + status toast
    act(() => {
      ed.chain().focus().insertContent(" Unflushable edit").run();
    });
    const rawFs = localStorage.getItem("capyedit-virtual-fs-v1");
    expect(rawFs).not.toBeNull();
    const parsedFs = JSON.parse(rawFs ?? "{}") as { dirs?: string[]; files?: Record<string, unknown> };
    parsedFs.dirs = (parsedFs.dirs ?? []).filter((d) => d !== "/CapyEditHome/General");
    localStorage.setItem("capyedit-virtual-fs-v1", JSON.stringify(parsedFs));

    vi.mocked(confirmDialog).mockResolvedValueOnce(false);
    const failedEvent = { preventDefault: vi.fn(), isPreventDefault: vi.fn(() => false) };
    await act(async () => {
      await closeHandler(failedEvent as never);
    });

    expect(confirmDialog).toHaveBeenCalledWith(
      "You have unsaved changes. Close anyway?",
      { title: "Unsaved Changes", kind: "warning" },
    );
    expect(failedEvent.preventDefault).toHaveBeenCalledTimes(1);
    const toast = screen.getByRole("status");
    expect(toast).toHaveAttribute("aria-live", "polite");
    expect(toast).toHaveTextContent(/Failed to save note:/i);
  });

  it("prompts and prevents close on dirty external/unnamed file during onCloseRequested", async () => {
    render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });
    expect(screen.getByText("Untitled")).toBeInTheDocument();

    const ed = getMountedEditor();
    act(() => {
      ed.chain().focus().insertContent(" Unsaved external scratch").run();
    });
    expect(screen.getByText("●")).toBeInTheDocument();

    const mockWindow = getCurrentWebviewWindow();
    const closeCalls = vi.mocked(mockWindow.onCloseRequested).mock.calls;
    const closeHandler = closeCalls[closeCalls.length - 1]?.[0];
    expect(closeHandler).toBeDefined();

    vi.mocked(confirmDialog).mockResolvedValueOnce(false);
    const event = { preventDefault: vi.fn(), isPreventDefault: vi.fn(() => false) };
    await act(async () => {
      await closeHandler(event as never);
    });

    expect(confirmDialog).toHaveBeenCalledWith(
      "You have unsaved changes. Close anyway?",
      { title: "Unsaved Changes", kind: "warning" },
    );
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("cancels pending 800ms auto-save timer before deleting an open workspace note or containing project", async () => {
    const writes: string[] = [];
    const originalSetItem = window.localStorage.setItem;
    const setItemSpy = vi.spyOn(window.localStorage, "setItem").mockImplementation((key, value) => {
      if (key === "capyedit-virtual-fs-v1") {
        writes.push(value);
      }
      return originalSetItem(key, value);
    });

    try {
      render(<App />);
      openLeftSidebar();

      const welcomeNoteBtn = await screen.findByRole("button", { name: /^Welcome$/i });
      await act(async () => {
        fireEvent.click(welcomeNoteBtn);
      });
      await waitFor(() => {
        expect(screen.getByText("Welcome.md")).toBeInTheDocument();
      });

      vi.useFakeTimers();
      const ed = getMountedEditor();
      act(() => {
        ed.chain().focus().insertContent(" Doomed note edit").run();
      });
      expect(screen.getByText("●")).toBeInTheDocument();

      writes.length = 0;
      fireEvent.click(screen.getByRole("button", { name: "Delete Welcome" }));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Confirm delete Welcome" }));
      });
      await act(async () => {
        vi.advanceTimersByTime(1000);
        await Promise.resolve();
        await Promise.resolve();
      });
      vi.useRealTimers();

      expect(writes.some((w) => w.includes("Doomed note edit"))).toBe(false);
      const afterNoteDeleteFs = JSON.parse(localStorage.getItem("capyedit-virtual-fs-v1") ?? "{}") as {
        files?: Record<string, unknown>;
      };
      expect(afterNoteDeleteFs.files?.["/CapyEditHome/General/Welcome.md"]).toBeUndefined();
      expect(screen.getByText("Untitled")).toBeInTheDocument();

      // Now create project "Work" + note inside it, edit, then delete project before 800ms timer fires
      fireEvent.click(screen.getByRole("button", { name: "New project" }));
      const newProjectInput = screen.getByLabelText("New project name");
      fireEvent.change(newProjectInput, { target: { value: "Work" } });
      await act(async () => {
        fireEvent.submit(newProjectInput.closest("form") as HTMLFormElement);
      });
      await waitFor(() => {
        expect(screen.getByText("Work")).toBeInTheDocument();
      });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "New note in Work" }));
      });
      await waitFor(() => {
        expect(screen.getByText("Untitled.md")).toBeInTheDocument();
      });

      vi.useFakeTimers();
      const projectEd = getMountedEditor();
      act(() => {
        projectEd.chain().focus().insertContent(" Doomed project edit").run();
      });
      expect(screen.getByText("●")).toBeInTheDocument();

      writes.length = 0;
      fireEvent.click(screen.getByRole("button", { name: "Delete project Work" }));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Confirm delete project Work" }));
      });
      await act(async () => {
        vi.advanceTimersByTime(1000);
        await Promise.resolve();
        await Promise.resolve();
      });
      vi.useRealTimers();

      expect(writes.some((w) => w.includes("Doomed project edit"))).toBe(false);
      const afterProjDeleteFs = JSON.parse(localStorage.getItem("capyedit-virtual-fs-v1") ?? "{}") as {
        files?: Record<string, unknown>;
      };
      expect(
        Object.keys(afterProjDeleteFs.files ?? {}).some((p) => p.startsWith("/CapyEditHome/Work/")),
      ).toBe(false);
      expect(screen.getByText("Untitled")).toBeInTheDocument();
    } finally {
      setItemSpy.mockRestore();
    }
  });

  it("saves workspace notes on Cmd+S via workspace.writeNote even in Tauri runtime without delegating to saveFile", async () => {
    render(<App />);
    openLeftSidebar();

    const welcomeNoteBtn = await screen.findByRole("button", { name: /^Welcome$/i });
    await act(async () => {
      fireEvent.click(welcomeNoteBtn);
    });
    await waitFor(() => {
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
    });

    const ed = getMountedEditor();
    act(() => {
      ed.chain().focus().insertContent(" Tauri Cmd+S sync").run();
    });
    expect(screen.getByText("●")).toBeInTheDocument();

    (window as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    await act(async () => {
      fireEvent.keyDown(window, { key: "s", metaKey: true });
    });

    await waitFor(() => {
      expect(screen.queryByText("●")).not.toBeInTheDocument();
    });
    expect(writeTextFile).not.toHaveBeenCalled();
    expect(localStorage.getItem("capyedit-virtual-fs-v1") ?? "").toContain("Tauri Cmd+S sync");
  });

  it("shows error toast with status/aria-live when moveNote or renameNote fails", async () => {
    const { container } = render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "New project" }));
    const newProjectInput = screen.getByLabelText("New project name");
    fireEvent.change(newProjectInput, { target: { value: "Work" } });
    await act(async () => {
      fireEvent.submit(newProjectInput.closest("form") as HTMLFormElement);
    });
    await waitFor(() => {
      expect(screen.getByText("Work")).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "New note in General" }));
    });
    await waitFor(() => {
      expect(screen.getByText("Untitled.md")).toBeInTheDocument();
    });

    // Remove underlying note file in virtual FS so move and rename throw an error
    const parsedFs = JSON.parse(localStorage.getItem("capyedit-virtual-fs-v1") ?? "{}") as {
      files?: Record<string, unknown>;
    };
    if (parsedFs.files) {
      delete parsedFs.files["/CapyEditHome/General/Untitled.md"];
    }
    localStorage.setItem("capyedit-virtual-fs-v1", JSON.stringify(parsedFs));

    const noteBtn = screen.getByRole("button", { name: /^Untitled$/i });
    const workDropTarget = container.querySelector<HTMLElement>('[data-project-drop-target="Work"]');
    expect(workDropTarget).not.toBeNull();
    if (workDropTarget) {
      vi.spyOn(workDropTarget, "getBoundingClientRect").mockReturnValue({
        left: 10,
        top: 200,
        right: 220,
        bottom: 260,
        width: 210,
        height: 60,
        x: 10,
        y: 200,
        toJSON: () => ({}),
      });
    }

    fireEvent.pointerDown(noteBtn, { button: 0, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(window, { clientX: 60, clientY: 220 });
    await act(async () => {
      fireEvent.pointerUp(window, { clientX: 60, clientY: 220 });
    });

    const moveToast = await screen.findByRole("status");
    expect(moveToast).toHaveAttribute("aria-live", "polite");
    expect(moveToast).toHaveClass("animate-toast-in");
    expect(moveToast).toHaveTextContent(/Failed to move note:/i);

    fireEvent.click(screen.getByLabelText("Dismiss notification"));

    fireEvent.doubleClick(screen.getByRole("button", { name: /^Untitled$/i }));
    const renameInput = screen.getByLabelText("Rename note Untitled");
    fireEvent.change(renameInput, { target: { value: "Broken Rename" } });
    await act(async () => {
      fireEvent.submit(renameInput.closest("form") as HTMLFormElement);
    });

    const renameToast = await screen.findByRole("status");
    expect(renameToast).toHaveAttribute("aria-live", "polite");
    expect(renameToast).toHaveTextContent(/Failed to rename note:/i);
  });

  it("flushes dirty workspace note and resets via newFile on Home Folder switch without leaking into recentFiles", async () => {
    vi.mocked(openDialog).mockResolvedValueOnce("/CustomCapyHome");
    render(<App />);
    openLeftSidebar();

    const welcomeNoteBtn = await screen.findByRole("button", { name: /^Welcome$/i });
    await act(async () => {
      fireEvent.click(welcomeNoteBtn);
    });
    await waitFor(() => {
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
    });

    const ed = getMountedEditor();
    act(() => {
      ed.chain().focus().insertContent(" Saved before home switch").run();
    });
    expect(screen.getByText("●")).toBeInTheDocument();

    fireEvent.click(screen.getByTitle("Settings"));
    fireEvent.click(await screen.findByRole("button", { name: /Settings\s*⌘,/i }));

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Choose Folder…" }));
    });

    await waitFor(() => {
      expect(screen.getByText("/CustomCapyHome")).toBeInTheDocument();
    });

    expect(localStorage.getItem("capyedit-virtual-fs-v1") ?? "").toContain("Saved before home switch");
    expect(screen.getByText("Untitled")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Recent/i })).not.toBeInTheDocument();
    expect(localStorage.getItem("capyedit-recent-files")).toBeNull();

    // Open the bootstrapped Welcome note inside /CustomCapyHome, then Reset Default
    fireEvent.click(screen.getByTitle("Close (Esc)"));
    const customWelcomeBtn = await screen.findByRole("button", { name: /^Welcome$/i });
    await act(async () => {
      fireEvent.click(customWelcomeBtn);
    });
    await waitFor(() => {
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Settings"));
    fireEvent.click(await screen.findByRole("button", { name: /Settings\s*⌘,/i }));
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Reset Default" }));
    });
    await waitFor(() => {
      expect(screen.getByText("/CapyEditHome")).toBeInTheDocument();
    });

    expect(screen.getByText("Untitled")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Recent/i })).not.toBeInTheDocument();
    expect(localStorage.getItem("capyedit-recent-files")).toBeNull();
  });

  it("invalidates slow readNote immediately on Cmd+N, Cmd+O, and prevents stale OS Open dialog from overwriting newer note selection", async () => {
    const vfs = createMemoryVirtualFsDriver("app-slow-read-race");
    (window as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const origImpls = {
      exists: pluginFs.exists.getMockImplementation(),
      mkdir: pluginFs.mkdir.getMockImplementation(),
      readDir: pluginFs.readDir.getMockImplementation(),
      readTextFile: pluginFs.readTextFile.getMockImplementation(),
      writeTextFile: pluginFs.writeTextFile.getMockImplementation(),
      rename: pluginFs.rename.getMockImplementation(),
      remove: pluginFs.remove.getMockImplementation(),
      copyFile: pluginFs.copyFile.getMockImplementation(),
      stat: pluginFs.stat.getMockImplementation(),
      openDialog: vi.mocked(openDialog).getMockImplementation(),
      confirmDialog: vi.mocked(confirmDialog).getMockImplementation(),
    };

    let welcomeReadPromiseFactory: ((path: string) => Promise<string>) | null = null;

    vi.mocked(pluginFs.exists).mockImplementation((p) => vfs.exists(String(p)));
    vi.mocked(pluginFs.mkdir).mockImplementation((p, opts) => vfs.mkdir(String(p), opts));
    vi.mocked(pluginFs.readDir).mockImplementation((p) =>
      vfs.readDir(String(p)) as ReturnType<typeof pluginFs.readDir>,
    );
    vi.mocked(pluginFs.writeTextFile).mockImplementation((p, c) =>
      vfs.writeTextFile(String(p), String(c)),
    );
    vi.mocked(pluginFs.rename).mockImplementation((o, n) => vfs.rename(String(o), String(n)));
    vi.mocked(pluginFs.remove).mockImplementation((p, opts) => vfs.remove(String(p), opts));
    vi.mocked(pluginFs.copyFile).mockImplementation((f, t) => vfs.copyFile(String(f), String(t)));
    vi.mocked(pluginFs.stat).mockImplementation(async (p) => {
      const s = await vfs.stat(String(p));
      return {
        ...s,
        mtime: s.mtimeMs !== null ? new Date(s.mtimeMs) : null,
      } as Awaited<ReturnType<typeof pluginFs.stat>>;
    });
    vi.mocked(pluginFs.readTextFile).mockImplementation(async (p) => {
      const target = String(p);
      if (target === "/mock/path/test.md") {
        return "# External Opened\n\nOpened via dialog.";
      }
      if (target.endsWith("/Welcome.md") && welcomeReadPromiseFactory) {
        return welcomeReadPromiseFactory(target);
      }
      return vfs.readTextFile(target);
    });

    try {
      render(<App />);
      openLeftSidebar();

      const welcomeBtn = await screen.findByRole("button", { name: /^Welcome$/i });

      // Part 1: Slow readNote in flight, user edits scratchpad & presses Cmd+O; readNote resolves during confirm
      let resolveSlowRead!: (val: string) => void;
      welcomeReadPromiseFactory = () =>
        new Promise<string>((resolve) => {
          resolveSlowRead = resolve;
        });

      fireEvent.click(welcomeBtn);
      await waitFor(() => {
        expect(resolveSlowRead).toBeTypeOf("function");
      });

      const ed = getMountedEditor();
      act(() => {
        ed.chain().focus().insertContent("Dirty scratchpad").run();
      });

      let resolveConfirm!: (val: boolean) => void;
      vi.mocked(confirmDialog).mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveConfirm = resolve;
          }),
      );

      fireEvent.keyDown(window, { key: "o", metaKey: true });
      await waitFor(() => {
        expect(resolveConfirm).toBeTypeOf("function");
      });

      // Delayed readNote resolves while Cmd+O confirm is still open — MUST NOT overwrite
      await act(async () => {
        resolveSlowRead("# Stale Welcome Overwrite");
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.queryByText("Welcome.md")).not.toBeInTheDocument();

      // Confirm Cmd+O and let openFile finish
      await act(async () => {
        resolveConfirm(true);
      });
      await waitFor(() => {
        expect(screen.getByText("test.md")).toBeInTheDocument();
      });
      expect(document.querySelector(".ProseMirror")).toHaveTextContent("External Opened");

      // Part 2: Slow readNote in flight, user edits & presses Cmd+N; readNote resolves during confirm
      let resolveSlowRead2!: (val: string) => void;
      welcomeReadPromiseFactory = () =>
        new Promise<string>((resolve) => {
          resolveSlowRead2 = resolve;
        });

      fireEvent.click(screen.getByRole("button", { name: /^Welcome$/i }));
      await waitFor(() => {
        expect(resolveSlowRead2).toBeTypeOf("function");
      });

      act(() => {
        getMountedEditor().chain().focus().insertContent(" Dirty before Cmd+N").run();
      });

      let resolveConfirm2!: (val: boolean) => void;
      vi.mocked(confirmDialog).mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveConfirm2 = resolve;
          }),
      );

      fireEvent.keyDown(window, { key: "n", metaKey: true });
      await waitFor(() => {
        expect(resolveConfirm2).toBeTypeOf("function");
      });

      await act(async () => {
        resolveSlowRead2("# Stale Welcome Overwrite 2");
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.queryByText("Welcome.md")).not.toBeInTheDocument();

      await act(async () => {
        resolveConfirm2(true);
      });
      await waitFor(() => {
        expect(screen.getByText("Untitled.md")).toBeInTheDocument();
      });
      expect(document.querySelector(".ProseMirror")).not.toHaveTextContent("Stale Welcome Overwrite");

      // Part 3: OS Open dialog is pending, user clicks Welcome in sidebar, then OS Open dialog resolves
      welcomeReadPromiseFactory = null;
      let resolvePicker!: (val: string | null) => void;
      vi.mocked(openDialog).mockImplementationOnce(
        () =>
          new Promise<string | null>((resolve) => {
            resolvePicker = resolve;
          }),
      );

      fireEvent.keyDown(window, { key: "o", metaKey: true });
      await waitFor(() => {
        expect(resolvePicker).toBeTypeOf("function");
      });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^Welcome$/i }));
      });
      await waitFor(() => {
        expect(screen.getByText("Welcome.md")).toBeInTheDocument();
      });

      await act(async () => {
        resolvePicker("/mock/path/test.md");
        await Promise.resolve();
        await Promise.resolve();
      });

      // Sidebar note selection wins; late-resolving OS Open dialog must NOT clobber Welcome.md
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
      expect(screen.queryByText("test.md")).not.toBeInTheDocument();

      // Part 4: handleLoadFile (via Recent tab) invalidates slow readNote and yields to newer note click
      localStorage.setItem(
        "capyedit-recent-files",
        JSON.stringify([{ path: "/mock/path/recent.md", name: "recent.md", openedAt: Date.now() }]),
      );
      let resolveRecentRead!: (val: string) => void;
      vi.mocked(pluginFs.readTextFile).mockImplementation(async (p) => {
        const target = String(p);
        if (target === "/mock/path/recent.md") {
          return new Promise<string>((resolve) => {
            resolveRecentRead = resolve;
          });
        }
        if (target.endsWith("/Welcome.md") && welcomeReadPromiseFactory) {
          return welcomeReadPromiseFactory(target);
        }
        return vfs.readTextFile(target);
      });

      cleanup();
      render(<App />);
      openLeftSidebar();
      const recentTab = await screen.findByRole("button", { name: /Recent/i });
      fireEvent.click(recentTab);
      fireEvent.click(await screen.findByTitle("/mock/path/recent.md"));
      await waitFor(() => {
        expect(resolveRecentRead).toBeTypeOf("function");
      });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /^Welcome$/i }));
      });
      await waitFor(() => {
        expect(screen.getByText("Welcome.md")).toBeInTheDocument();
      });

      await act(async () => {
        resolveRecentRead("# Late Recent Content");
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByText("Welcome.md")).toBeInTheDocument();
      expect(screen.queryByText("recent.md")).not.toBeInTheDocument();
    } finally {
      vi.mocked(pluginFs.exists).mockImplementation(
        origImpls.exists ?? (() => Promise.resolve(false)),
      );
      vi.mocked(pluginFs.mkdir).mockImplementation(
        origImpls.mkdir ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.readDir).mockImplementation(
        origImpls.readDir ?? (() => Promise.resolve([])),
      );
      vi.mocked(pluginFs.readTextFile).mockImplementation(
        origImpls.readTextFile ?? (() => Promise.resolve("# Mock Content\n\nThis is test content.")),
      );
      vi.mocked(pluginFs.writeTextFile).mockImplementation(
        origImpls.writeTextFile ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.rename).mockImplementation(
        origImpls.rename ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.remove).mockImplementation(
        origImpls.remove ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.copyFile).mockImplementation(
        origImpls.copyFile ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.stat).mockImplementation(
        origImpls.stat ??
          (() => Promise.resolve({ isDirectory: false, isFile: true, mtime: null } as never)),
      );
      vi.mocked(openDialog).mockImplementation(
        origImpls.openDialog ?? (() => Promise.resolve("/mock/path/test.md")),
      );
      vi.mocked(confirmDialog).mockImplementation(
        origImpls.confirmDialog ?? (() => Promise.resolve(true)),
      );
    }
  });

  it("handles post-delete readNote failure by resetting to blank Untitled and toasting Failed to open note", async () => {
    const vfs = createMemoryVirtualFsDriver("app-post-delete-read-fail");
    (window as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const origImpls = {
      exists: pluginFs.exists.getMockImplementation(),
      mkdir: pluginFs.mkdir.getMockImplementation(),
      readDir: pluginFs.readDir.getMockImplementation(),
      readTextFile: pluginFs.readTextFile.getMockImplementation(),
      writeTextFile: pluginFs.writeTextFile.getMockImplementation(),
      rename: pluginFs.rename.getMockImplementation(),
      remove: pluginFs.remove.getMockImplementation(),
      copyFile: pluginFs.copyFile.getMockImplementation(),
      stat: pluginFs.stat.getMockImplementation(),
    };

    let failWelcomeRead = false;

    vi.mocked(pluginFs.exists).mockImplementation((p) => vfs.exists(String(p)));
    vi.mocked(pluginFs.mkdir).mockImplementation((p, opts) => vfs.mkdir(String(p), opts));
    vi.mocked(pluginFs.readDir).mockImplementation((p) =>
      vfs.readDir(String(p)) as ReturnType<typeof pluginFs.readDir>,
    );
    vi.mocked(pluginFs.writeTextFile).mockImplementation((p, c) =>
      vfs.writeTextFile(String(p), String(c)),
    );
    vi.mocked(pluginFs.rename).mockImplementation((o, n) => vfs.rename(String(o), String(n)));
    vi.mocked(pluginFs.remove).mockImplementation((p, opts) => vfs.remove(String(p), opts));
    vi.mocked(pluginFs.copyFile).mockImplementation((f, t) => vfs.copyFile(String(f), String(t)));
    vi.mocked(pluginFs.stat).mockImplementation(async (p) => {
      const s = await vfs.stat(String(p));
      return {
        ...s,
        mtime: s.mtimeMs !== null ? new Date(s.mtimeMs) : null,
      } as Awaited<ReturnType<typeof pluginFs.stat>>;
    });
    vi.mocked(pluginFs.readTextFile).mockImplementation(async (p) => {
      const target = String(p);
      if (failWelcomeRead && target.endsWith("/Welcome.md")) {
        throw new Error("Disk read error");
      }
      return vfs.readTextFile(target);
    });

    try {
      render(<App />);
      openLeftSidebar();

      await waitFor(() => {
        expect(screen.getByText("General")).toBeInTheDocument();
        expect(screen.getByText("Welcome")).toBeInTheDocument();
      });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "New note in General" }));
      });
      await waitFor(() => {
        expect(screen.getByText("Untitled.md")).toBeInTheDocument();
      });

      failWelcomeRead = true;

      fireEvent.click(screen.getByRole("button", { name: "Delete Untitled" }));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Confirm delete Untitled" }));
      });

      const toast = await screen.findByRole("status");
      expect(toast).toHaveTextContent(/Failed to open note:/i);
      expect(toast).not.toHaveTextContent(/Failed to delete note:/i);
      expect(screen.getByText("Untitled")).toBeInTheDocument();
      expect(screen.queryByText("Untitled.md")).not.toBeInTheDocument();
    } finally {
      vi.mocked(pluginFs.exists).mockImplementation(
        origImpls.exists ?? (() => Promise.resolve(false)),
      );
      vi.mocked(pluginFs.mkdir).mockImplementation(
        origImpls.mkdir ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.readDir).mockImplementation(
        origImpls.readDir ?? (() => Promise.resolve([])),
      );
      vi.mocked(pluginFs.readTextFile).mockImplementation(
        origImpls.readTextFile ?? (() => Promise.resolve("# Mock Content\n\nThis is test content.")),
      );
      vi.mocked(pluginFs.writeTextFile).mockImplementation(
        origImpls.writeTextFile ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.rename).mockImplementation(
        origImpls.rename ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.remove).mockImplementation(
        origImpls.remove ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.copyFile).mockImplementation(
        origImpls.copyFile ?? (() => Promise.resolve()),
      );
      vi.mocked(pluginFs.stat).mockImplementation(
        origImpls.stat ??
          (() => Promise.resolve({ isDirectory: false, isFile: true, mtime: null } as never)),
      );
    }
  });

  it("opens FindReplaceBar on Cmd+F and Universal Search on Cmd+Shift+F with focused input", async () => {
    render(<App />);
    openLeftSidebar();

    // Wait for initial workspace load
    await waitFor(() => {
      expect(screen.getByText("Welcome")).toBeInTheDocument();
    });

    // Cmd+F opens normal in-document FindReplaceBar (not Universal Search)
    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(await screen.findByPlaceholderText("Find")).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText("Search notes, content, or settings…"),
    ).not.toBeInTheDocument();

    // Cmd+Shift+F closes FindReplaceBar, opens Universal Search, and focuses the textbox
    fireEvent.keyDown(window, { key: "f", metaKey: true, shiftKey: true });
    const searchInput = await screen.findByPlaceholderText(
      "Search notes, content, or settings…",
    );
    expect(searchInput).toHaveFocus();

    // Real-time search matches settings (e.g. Ollama) -> Enter opens AI Settings on Ollama
    fireEvent.change(searchInput, { target: { value: "Ollama" } });
    expect(
      await screen.findByRole("option", { name: /Ollama AI/i }),
    ).toBeInTheDocument();
    fireEvent.keyDown(searchInput, { key: "Enter" });

    expect(await screen.findByLabelText("Settings")).toBeInTheDocument();
    expect(screen.getByText("Server URL")).toBeInTheDocument();

    // Re-open Universal Search with Cmd+Shift+F, verify focus & note search matches Welcome
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "f", metaKey: true, shiftKey: true });
    const searchInput2 = await screen.findByPlaceholderText(
      "Search notes, content, or settings…",
    );
    expect(searchInput2).toHaveFocus();
    fireEvent.change(searchInput2, { target: { value: "Welcome" } });
    expect(screen.getByRole("option", { name: /Welcome/i })).toBeInTheDocument();
  });

  it("moves deleted notes to Trash with Undo toast and restores them from Sidebar Trash", async () => {
    localStorage.clear();

    render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
      expect(screen.getByText("Welcome")).toBeInTheDocument();
    });

    // Create a second note and delete it
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "New note in General" }));
    });
    const noteBtn = await screen.findByRole("button", { name: "Untitled" });
    expect(noteBtn).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete Untitled" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirm delete Untitled" }));
    });

    const toast = await screen.findByRole("status");
    expect(toast).toHaveTextContent(/Moved "Untitled" to Trash/i);
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Untitled" })).not.toBeInTheDocument();

    // Expand Trash section in Sidebar and restore Untitled
    const trashToggle = screen.getByRole("button", { name: /Trash/i });
    fireEvent.click(trashToggle);
    expect(screen.getByRole("button", { name: "Restore Untitled" })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore Untitled" }));
    });

    expect(await screen.findByRole("button", { name: "Untitled" })).toBeInTheDocument();
    const restoreToast = await screen.findByRole("status");
    expect(restoreToast).toHaveTextContent(/Restored "Untitled" to General/i);
  });

  it("auto-renames Untitled workspace note once after title settles on autosave", async () => {
    localStorage.clear();

    render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByTitle("New file (Cmd+N)"));
    });
    await waitFor(() => {
      expect(screen.getByText("Untitled.md")).toBeInTheDocument();
    });

    vi.useFakeTimers();
    const ed = getMountedEditor();

    // Single heading line (still typing title): 800ms autosave saves content but does NOT rename yet
    act(() => {
      ed.chain().focus().setContent("<h1>Q3 Roadmap</h1>").run();
    });
    await act(async () => {
      vi.advanceTimersByTime(850);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("Untitled.md")).toBeInTheDocument();

    // Moving past the title line settles it -> next 800ms autosave renames to Q3 Roadmap.md
    act(() => {
      ed.chain().focus().setContent("<h1>Q3 Roadmap</h1><p>Body text</p>").run();
    });
    await act(async () => {
      vi.advanceTimersByTime(850);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByText("Q3 Roadmap.md")).toBeInTheDocument();
    });
    expect(screen.getByTitle("Q3 Roadmap")).toBeInTheDocument();
    expect(screen.queryByText("Untitled.md")).not.toBeInTheDocument();

    // Subsequent edits should NOT auto-rename again once renamed
    vi.useFakeTimers();
    act(() => {
      ed.chain().focus().setContent("<h1>Changed Heading</h1><p>Body text</p>").run();
    });
    await act(async () => {
      vi.advanceTimersByTime(850);
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();
    expect(screen.getByText("Q3 Roadmap.md")).toBeInTheDocument();
  });

  it("auto-renames Untitled workspace note immediately on Cmd+S and supports TitleBar click-to-rename", async () => {
    localStorage.clear();

    render(<App />);
    openLeftSidebar();

    await waitFor(() => {
      expect(screen.getByText("General")).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByTitle("New file (Cmd+N)"));
    });
    await waitFor(() => {
      expect(screen.getByText("Untitled.md")).toBeInTheDocument();
    });

    const ed = getMountedEditor();
    act(() => {
      ed.chain().focus().setContent("<h1>Quick Note</h1>").run();
    });

    // Cmd+S forces immediate auto-rename even on a single title line
    await act(async () => {
      fireEvent.keyDown(window, { key: "s", metaKey: true });
    });

    await waitFor(() => {
      expect(screen.getByText("Quick Note.md")).toBeInTheDocument();
    });
    expect(screen.getByTitle("Quick Note")).toBeInTheDocument();

    // Click TitleBar filename to rename inline in 1 click
    fireEvent.click(screen.getByRole("button", { name: "Rename Quick Note.md" }));
    const renameInput = screen.getByLabelText("Rename current file");
    fireEvent.change(renameInput, { target: { value: "Renamed Note" } });
    await act(async () => {
      fireEvent.keyDown(renameInput, { key: "Enter" });
    });

    await waitFor(() => {
      expect(screen.getByText("Renamed Note.md")).toBeInTheDocument();
    });
    expect(screen.getByTitle("Renamed Note")).toBeInTheDocument();
  });
});


