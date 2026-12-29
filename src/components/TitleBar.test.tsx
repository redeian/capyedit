import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TitleBar } from "./TitleBar";

const defaultProps = {
  fileName: "Untitled",
  isDirty: false,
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
  onOpenSettings: vi.fn(),
  onOpenShortcutsHelp: vi.fn(),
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

  it("marks center title icon, filename, and dirty indicator pointer-events-none inside drag region", () => {
    render(<TitleBar {...defaultProps} fileName="notes.md" isDirty={true} />);
    const filename = screen.getByText("notes.md");
    const dirtyDot = screen.getByText("●");
    const dragRegion = filename.parentElement;
    const icon = dragRegion?.querySelector("svg");

    expect(dragRegion).toHaveAttribute("data-tauri-drag-region");
    expect(icon?.getAttribute("class")).toContain("pointer-events-none");
    expect(filename).toHaveClass("pointer-events-none");
    expect(dirtyDot).toHaveClass("pointer-events-none");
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
    expect(screen.getByTitle("Toggle sidebar (Cmd+E / Cmd+\\)")).toBeInTheDocument();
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
    await userEvent.click(screen.getByTitle("Toggle sidebar (Cmd+E / Cmd+\\)"));
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
  });

  it("calls onToggleRawMode when Visual/Source is clicked", async () => {
    const onToggleRawMode = vi.fn();
    render(<TitleBar {...defaultProps} onToggleRawMode={onToggleRawMode} />);
    await userEvent.click(screen.getByText("Visual"));
    expect(onToggleRawMode).toHaveBeenCalledTimes(1);
  });

  describe("settings menu", () => {
    it("opens menu when settings button is clicked", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("Settings")).toBeInTheDocument();
      expect(screen.getByText("Keyboard Shortcuts")).toBeInTheDocument();
    });

    it("closes menu when clicking outside", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("Settings")).toBeInTheDocument();

      // Click the editor area (outside the menu)
      await userEvent.click(screen.getByText("Visual"));
      // Menu should close — Settings should no longer be visible
      await vi.waitFor(() => {
        expect(screen.queryByText("Settings")).not.toBeInTheDocument();
      });
    });

    it("calls onOpenSettings when Settings is clicked", async () => {
      const onOpenSettings = vi.fn();
      render(<TitleBar {...defaultProps} onOpenSettings={onOpenSettings} />);
      await userEvent.click(screen.getByTitle("Settings"));
      await userEvent.click(screen.getByText("Settings"));
      expect(onOpenSettings).toHaveBeenCalledTimes(1);
    });

    it("calls onOpenShortcutsHelp when Keyboard Shortcuts is clicked", async () => {
      const onOpenShortcutsHelp = vi.fn();
      render(<TitleBar {...defaultProps} onOpenShortcutsHelp={onOpenShortcutsHelp} />);
      await userEvent.click(screen.getByTitle("Settings"));
      await userEvent.click(screen.getByText("Keyboard Shortcuts"));
      expect(onOpenShortcutsHelp).toHaveBeenCalledTimes(1);
    });

    it("closes menu with Escape key", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("Settings")).toBeInTheDocument();

      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByText("Settings")).not.toBeInTheDocument();
      });
    });

    it("does not render an Appearance section in the settings menu", async () => {
      render(<TitleBar {...defaultProps} />);
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.queryByText(/Appearance/i)).not.toBeInTheDocument();
      expect(screen.getByText("Settings")).toBeInTheDocument();
      expect(screen.getByText("Keyboard Shortcuts")).toBeInTheDocument();
    });

    it("closes export menu when clicking outside and closes other menu on toggle", async () => {
      render(<TitleBar {...defaultProps} />);

      // Open Export menu, then click outside -> closes
      await userEvent.click(screen.getByTitle("Export"));
      expect(screen.getByText("PDF")).toBeInTheDocument();
      await userEvent.click(screen.getByText("Visual"));
      await waitFor(() => {
        expect(screen.queryByText("PDF")).not.toBeInTheDocument();
      });

      // Open Export menu, then open Settings -> Export closes, Settings opens
      await userEvent.click(screen.getByTitle("Export"));
      expect(screen.getByText("PDF")).toBeInTheDocument();
      await userEvent.click(screen.getByTitle("Settings"));
      expect(screen.getByText("Settings")).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText("PDF")).not.toBeInTheDocument();
      });

      // Open Export while Settings is open -> Settings closes, Export opens
      await userEvent.click(screen.getByTitle("Export"));
      expect(screen.getByText("PDF")).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByText("Settings")).not.toBeInTheDocument();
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

  it("renders Zen mode button and calls onToggleZenMode when clicked", () => {
    const onToggleZenMode = vi.fn();
    render(<TitleBar {...defaultProps} onToggleZenMode={onToggleZenMode} />);
    const zenBtn = screen.getByTitle(/Zen mode/i);
    expect(zenBtn).toBeInTheDocument();
    fireEvent.click(zenBtn);
    expect(onToggleZenMode).toHaveBeenCalledTimes(1);
  });

  it("renders AI Assistant button and calls onToggleAiPanel when clicked", async () => {
    const onToggleAiPanel = vi.fn();
    render(<TitleBar {...defaultProps} onToggleAiPanel={onToggleAiPanel} />);
    const aiBtn = screen.getByTitle("AI Assistant (Cmd+J)");
    expect(aiBtn).toBeInTheDocument();
    await userEvent.click(aiBtn);
    expect(onToggleAiPanel).toHaveBeenCalledTimes(1);
  });

  it("renders transparent root with relative z-30 so dropdown menus stack above editor sheet", () => {
    const { container } = render(<TitleBar {...defaultProps} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass("bg-transparent", "relative", "z-30");
    expect(root).not.toHaveClass("bg-bg-chrome");
  });

  it("raises active menu capsule z-index above neighboring capsules when opened", async () => {
    render(<TitleBar {...defaultProps} />);
    const settingsBtn = screen.getByTitle("Settings");
    const settingsCapsule = settingsBtn.closest(".liquid-glass-capsule") as HTMLElement;
    expect(settingsCapsule).not.toHaveClass("z-20");

    await userEvent.click(settingsBtn);
    expect(settingsCapsule).toHaveClass("relative", "z-20");
  });

  it("applies active styling when aiPanelOpen is true", () => {
    render(<TitleBar {...defaultProps} aiPanelOpen={true} />);
    const aiBtn = screen.getByTitle("AI Assistant (Cmd+J)");
    expect(aiBtn.className).toContain("text-accent");
  });

  describe("inline filename rename", () => {
    it("opens inline input with stripped extension on click and commits on Enter", async () => {
      const onRenameFile = vi.fn();
      render(<TitleBar {...defaultProps} fileName="Untitled.md" onRenameFile={onRenameFile} />);

      await userEvent.click(screen.getByRole("button", { name: "Rename Untitled.md" }));
      const input = screen.getByLabelText("Rename current file") as HTMLInputElement;
      expect(input).toHaveValue("Untitled");
      expect(input).toHaveFocus();

      await userEvent.clear(input);
      await userEvent.type(input, "Q3 Product Roadmap{Enter}");

      expect(onRenameFile).toHaveBeenCalledTimes(1);
      expect(onRenameFile).toHaveBeenCalledWith("Q3 Product Roadmap");
      expect(screen.queryByLabelText("Rename current file")).not.toBeInTheDocument();
    });

    it("commits once on blur and ignores Escape, empty, or unchanged names", async () => {
      const onRenameFile = vi.fn();
      render(<TitleBar {...defaultProps} fileName="Notes.md" onRenameFile={onRenameFile} />);

      // Escape cancels without calling onRenameFile
      await userEvent.click(screen.getByRole("button", { name: "Rename Notes.md" }));
      const input1 = screen.getByLabelText("Rename current file");
      await userEvent.clear(input1);
      await userEvent.type(input1, "Discarded{Escape}");
      expect(onRenameFile).not.toHaveBeenCalled();

      // Empty/whitespace does not call onRenameFile
      await userEvent.click(screen.getByRole("button", { name: "Rename Notes.md" }));
      const input2 = screen.getByLabelText("Rename current file");
      await userEvent.clear(input2);
      await userEvent.type(input2, "   {Enter}");
      expect(onRenameFile).not.toHaveBeenCalled();

      // Unchanged name does not call onRenameFile
      await userEvent.click(screen.getByRole("button", { name: "Rename Notes.md" }));
      const input3 = screen.getByLabelText("Rename current file");
      fireEvent.blur(input3);
      expect(onRenameFile).not.toHaveBeenCalled();

      // Blur commits edited name once
      await userEvent.click(screen.getByRole("button", { name: "Rename Notes.md" }));
      const input4 = screen.getByLabelText("Rename current file");
      await userEvent.clear(input4);
      await userEvent.type(input4, "Sprint Plan");
      fireEvent.blur(input4);
      expect(onRenameFile).toHaveBeenCalledTimes(1);
      expect(onRenameFile).toHaveBeenCalledWith("Sprint Plan");
    });
  });
});
