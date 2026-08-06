import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TitleBar } from "./TitleBar";

const defaultProps = {
  fileName: "Untitled",
  isDirty: false,
  theme: "light" as const,
  onToggleTheme: vi.fn(),
  onNew: vi.fn(),
  onOpen: vi.fn(),
  onSave: vi.fn(),
  onExportPdf: vi.fn(),
  onExportWord: vi.fn(),
  onToggleSidebar: vi.fn(),
  sidebarVisible: true,
  rawMode: false,
  onToggleRawMode: vi.fn(),
  exporting: null,
  onOpenAISettings: vi.fn(),
  onOpenShortcutsHelp: vi.fn(),
  aiModel: "",
  hermesConnected: false,
  onOpenHermes: vi.fn(),
  onPresent: vi.fn(),
};

describe("TitleBar", () => {
  it("renders file name", () => {
    render(<TitleBar {...defaultProps} />);
    expect(screen.getByText("Untitled")).toBeInTheDocument();
  });

  it("shows dirty indicator when file is modified", () => {
    render(<TitleBar {...defaultProps} isDirty={true} />);
    // The dirty indicator is a red dot character
    expect(screen.getByText("●")).toBeInTheDocument();
  });

  it("hides dirty indicator when file is clean", () => {
    render(<TitleBar {...defaultProps} isDirty={false} />);
    expect(screen.queryByText("●")).not.toBeInTheDocument();
  });

  it("renders all file operation buttons", () => {
    render(<TitleBar {...defaultProps} />);
    expect(screen.getByTitle("New file (Cmd+N)")).toBeInTheDocument();
    expect(screen.getByTitle("Open file (Cmd+O)")).toBeInTheDocument();
    expect(screen.getByTitle("Save (Cmd+S)")).toBeInTheDocument();
  });

  it("renders export button", () => {
    render(<TitleBar {...defaultProps} />);
    expect(screen.getByTitle("Export")).toBeInTheDocument();
  });

  it("disables export button when exporting", () => {
    render(<TitleBar {...defaultProps} exporting="pdf" />);
    const btn = screen.getByTitle("Exporting PDF…");
    expect(btn).toBeDisabled();
  });

  it("renders sidebar toggle", () => {
    render(<TitleBar {...defaultProps} />);
    expect(screen.getByTitle("Toggle outline (Cmd+\\)")).toBeInTheDocument();
  });

  it("shows Visual/Source toggle", () => {
    render(<TitleBar {...defaultProps} />);
    expect(screen.getByText("Visual")).toBeInTheDocument();
    expect(screen.getByText("Source")).toBeInTheDocument();
  });

  it("highlights Visual when in WYSIWYG mode", () => {
    render(<TitleBar {...defaultProps} rawMode={false} />);
    const visual = screen.getByText("Visual");
    const source = screen.getByText("Source");
    // Visual should have the "active" styling class
    expect(visual.className).toContain("bg-surface");
    expect(source.className).not.toContain("bg-surface");
  });

  it("highlights Source when in raw mode", () => {
    render(<TitleBar {...defaultProps} rawMode={true} />);
    const visual = screen.getByText("Visual");
    const source = screen.getByText("Source");
    expect(source.className).toContain("bg-surface");
    expect(visual.className).not.toContain("bg-surface");
  });

  it("calls onNew when New file button is clicked", async () => {
    const onNew = vi.fn();
    render(<TitleBar {...defaultProps} onNew={onNew} />);
    await userEvent.click(screen.getByTitle("New file (Cmd+N)"));
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it("calls onOpen when Open file button is clicked", async () => {
    const onOpen = vi.fn();
    render(<TitleBar {...defaultProps} onOpen={onOpen} />);
    await userEvent.click(screen.getByTitle("Open file (Cmd+O)"));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("calls onSave when Save button is clicked", async () => {
    const onSave = vi.fn();
    render(<TitleBar {...defaultProps} onSave={onSave} />);
    await userEvent.click(screen.getByTitle("Save (Cmd+S)"));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("calls onExportPdf when PDF is chosen from export menu", async () => {
    const onExportPdf = vi.fn();
    render(<TitleBar {...defaultProps} onExportPdf={onExportPdf} />);
    await userEvent.click(screen.getByTitle("Export"));
    await userEvent.click(screen.getByText("PDF"));
    expect(onExportPdf).toHaveBeenCalledTimes(1);
  });

  it("calls onExportWord when Word is chosen from export menu", async () => {
    const onExportWord = vi.fn();
    render(<TitleBar {...defaultProps} onExportWord={onExportWord} />);
    await userEvent.click(screen.getByTitle("Export"));
    await userEvent.click(screen.getByText("Word"));
    expect(onExportWord).toHaveBeenCalledTimes(1);
  });

  it("calls onToggleSidebar when sidebar toggle is clicked", async () => {
    const onToggleSidebar = vi.fn();
    render(<TitleBar {...defaultProps} onToggleSidebar={onToggleSidebar} />);
    await userEvent.click(screen.getByTitle("Toggle outline (Cmd+\\)"));
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
  });

  it("calls onToggleRawMode when Visual/Source is clicked", async () => {
    const onToggleRawMode = vi.fn();
    render(<TitleBar {...defaultProps} onToggleRawMode={onToggleRawMode} />);
    await userEvent.click(screen.getByText("Visual"));
    expect(onToggleRawMode).toHaveBeenCalledTimes(1);
  });

  it("shows Hermes button with connected styling", () => {
    render(<TitleBar {...defaultProps} hermesConnected={true} />);
    const btn = screen.getByTitle("Hermes connected — click to open");
    expect(btn).toBeInTheDocument();
  });

  it("shows Hermes button with disconnected styling", () => {
    render(<TitleBar {...defaultProps} hermesConnected={false} />);
    const btn = screen.getByTitle("Hermes — click to open");
    expect(btn).toBeInTheDocument();
  });

  describe("settings menu", () => {
    it("opens menu when settings button is clicked", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("AI Settings")).toBeInTheDocument();
      expect(screen.getByText("Keyboard Shortcuts")).toBeInTheDocument();
      expect(screen.getByText("Theme")).toBeInTheDocument();
    });

    it("closes menu when clicking outside", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("AI Settings")).toBeInTheDocument();

      // Click the editor area (outside the menu)
      await userEvent.click(screen.getByText("Visual"));
      // Menu should close — AI Settings should no longer be visible
      // (it's in a portal-like dropdown, so it disappears from the DOM)
      await vi.waitFor(() => {
        expect(screen.queryByText("AI Settings")).not.toBeInTheDocument();
      });
    });

    it("calls onOpenAISettings when AI Settings is clicked", async () => {
      const onOpenAISettings = vi.fn();
      render(<TitleBar {...defaultProps} onOpenAISettings={onOpenAISettings} />);
      await userEvent.click(screen.getByTitle("Settings"));
      await userEvent.click(screen.getByText("AI Settings"));
      expect(onOpenAISettings).toHaveBeenCalledTimes(1);
    });

    it("calls onOpenShortcutsHelp when Keyboard Shortcuts is clicked", async () => {
      const onOpenShortcutsHelp = vi.fn();
      render(<TitleBar {...defaultProps} onOpenShortcutsHelp={onOpenShortcutsHelp} />);
      await userEvent.click(screen.getByTitle("Settings"));
      await userEvent.click(screen.getByText("Keyboard Shortcuts"));
      expect(onOpenShortcutsHelp).toHaveBeenCalledTimes(1);
    });

    it("shows AI model name in menu when set", async () => {
      render(<TitleBar {...defaultProps} aiModel="llama3.2" />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("llama3.2")).toBeInTheDocument();
    });

    it("closes menu with Escape key", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("AI Settings")).toBeInTheDocument();

      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByText("AI Settings")).not.toBeInTheDocument();
      });
    });
  });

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
});
