import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AISettingsPanel } from "./AISettingsPanel";

const baseProps = {
  open: true,
  onClose: vi.fn(),
  initialCategory: "pdf" as const,
  url: "",
  models: [] as string[],
  selectedModel: "",
  connectionStatus: "idle" as const,
  connectionError: null,
  onUpdateUrl: vi.fn(),
  onSelectModel: vi.fn(),
  onConnect: vi.fn(),
  apiKey: "",
  webSearchProvider: "duckduckgo" as const,
  onUpdateApiKey: vi.fn(),
  onSetWebSearchProvider: vi.fn(),
  hermesUrl: "",
  hermesModels: [] as string[],
  hermesSelectedModel: "",
  hermesConnectionStatus: "idle" as const,
  hermesConnectionError: null,
  hermesCliPath: "",
  hermesApiKey: "",
  hermesMode: "api" as const,
  onHermesUpdateUrl: vi.fn(),
  onHermesSelectModel: vi.fn(),
  onHermesUpdateCliPath: vi.fn(),
  onHermesUpdateApiKey: vi.fn(),
  onHermesConnect: vi.fn(),
  onHermesUpdateMode: vi.fn(),
  onHermesDetectPath: vi.fn().mockResolvedValue(null),
  recentFilesCount: 5,
  onSetRecentFilesCount: vi.fn(),
  theme: "light" as const,
  onToggleTheme: vi.fn(),
  onSelectTheme: vi.fn(),
  onOpenShortcutsHelp: vi.fn(),
};

describe("AISettingsPanel PDF export section", () => {
  it("renders the live preview, presets and fine-tune controls", () => {
    render(
      <AISettingsPanel
        {...baseProps}
        pdfTheme="modern"
        onApplyPdfTheme={vi.fn()}
        pdfCustomSettings={{}}
        onUpdatePdfCustomSetting={vi.fn()}
        onResetPdfCustomSettings={vi.fn()}
        onClearPdfCustomSettings={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Live PDF export preview")).toBeInTheDocument();
    expect(screen.getByText("Preset theme")).toBeInTheDocument();
    expect(screen.getByText("Typography")).toBeInTheDocument();
    expect(screen.getByText("Live preview")).toBeInTheDocument();
    // All preset names present (some names also appear in the table-style select).
    for (const name of ["Modern Clean", "Classic Book", "Academic", "Minimal", "Editorial"]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });

  it("selecting a preset calls onApplyPdfTheme", () => {
    const onApply = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        pdfTheme="modern"
        onApplyPdfTheme={onApply}
        pdfCustomSettings={{}}
        onUpdatePdfCustomSetting={vi.fn()}
        onResetPdfCustomSettings={vi.fn()}
        onClearPdfCustomSettings={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText("Classic Book"));
    expect(onApply).toHaveBeenCalledWith("classic");
  });

  it("changing font family updates the custom setting", () => {
    const onUpdate = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        pdfTheme="modern"
        onApplyPdfTheme={vi.fn()}
        pdfCustomSettings={{}}
        onUpdatePdfCustomSetting={onUpdate}
        onResetPdfCustomSettings={vi.fn()}
        onClearPdfCustomSettings={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByDisplayValue("Sarabun (Sans)"), {
      target: { value: "NotoSerifThai" },
    });
    expect(onUpdate).toHaveBeenCalledWith("fontFamily", "NotoSerifThai");
  });
});

describe("AISettingsPanel General section", () => {
  it("renders the recent-files count, theme and shortcuts controls", () => {
    render(<AISettingsPanel {...baseProps} initialCategory="general" />);
    expect(screen.getByText("Recent files shown")).toBeInTheDocument();
    expect(screen.getByText("Theme")).toBeInTheDocument();
    expect(screen.getByText("Keyboard Shortcuts")).toBeInTheDocument();
  });

  it("increments and decrements the recent-files count", () => {
    const onSet = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        recentFilesCount={5}
        onSetRecentFilesCount={onSet}
      />,
    );
    fireEvent.click(screen.getByTitle("Increase"));
    expect(onSet).toHaveBeenCalledWith(6);
    fireEvent.click(screen.getByTitle("Decrease"));
    expect(onSet).toHaveBeenCalledWith(4);
  });

  it("selects Light, Dark, or Sage theme via segmented control", () => {
    const onSelectTheme = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        theme="light"
        onSelectTheme={onSelectTheme}
      />,
    );
    const lightBtn = screen.getByRole("button", { name: /Light/i });
    const darkBtn = screen.getByRole("button", { name: /Dark/i });
    const sageBtn = screen.getByRole("button", { name: /Sage/i });

    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    expect(darkBtn).toHaveAttribute("aria-pressed", "false");
    expect(sageBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(darkBtn);
    expect(onSelectTheme).toHaveBeenCalledWith("dark");
    fireEvent.click(sageBtn);
    expect(onSelectTheme).toHaveBeenCalledWith("green");
    fireEvent.click(lightBtn);
    expect(onSelectTheme).toHaveBeenCalledWith("light");
  });

  it("falls back to onToggleTheme when onSelectTheme is omitted", () => {
    const onToggle = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        theme="light"
        onSelectTheme={undefined}
        onToggleTheme={onToggle}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Dark/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <AISettingsPanel {...baseProps} open={false} initialCategory="general" />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("closes when clicking the backdrop and ignores clicks inside the dialog sheet", () => {
    const onClose = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        onClose={onClose}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Settings" });
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("pins the close button directly inside role=dialog without overriding glass shadow", () => {
    render(<AISettingsPanel {...baseProps} initialCategory="general" />);
    const dialog = screen.getByRole("dialog", { name: "Settings" });
    const closeBtn = screen.getByTitle("Close (Esc)");

    expect(closeBtn.parentElement).toBe(dialog);
    expect(closeBtn).toHaveClass("z-10");
    expect(dialog).not.toHaveClass("shadow-2xl");
  });

  it("renders the status bar toggle and reflects showStatusBar", () => {
    const { rerender } = render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        showStatusBar={true}
      />,
    );
    expect(screen.getByText("Status bar")).toBeInTheDocument();
    expect(
      screen.getByText("Display word count and zoom slider at the bottom of the window."),
    ).toBeInTheDocument();
    const toggle = screen.getByTestId("toggle-status-bar-btn");
    expect(toggle).toHaveAttribute("aria-checked", "true");

    rerender(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        showStatusBar={false}
      />,
    );
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("calls onToggleShowStatusBar when status bar toggle is clicked", () => {
    const onToggleShowStatusBar = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        showStatusBar={true}
        onToggleShowStatusBar={onToggleShowStatusBar}
      />,
    );
    const toggle = screen.getByTestId("toggle-status-bar-btn");
    fireEvent.click(toggle);
    expect(onToggleShowStatusBar).toHaveBeenCalledTimes(1);
  });

  it("renders Workspace Home Folder path, counts, Choose Folder, and conditional Reset Default", () => {
    const onChooseHomeFolder = vi.fn();
    const onResetHomeFolder = vi.fn();

    const { rerender } = render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        homeFolderPath="~/CapyEditHome"
        isCustomHomeFolder={false}
        projectCount={2}
        noteCount={5}
        onChooseHomeFolder={onChooseHomeFolder}
        onResetHomeFolder={onResetHomeFolder}
      />,
    );

    expect(screen.getByText("Workspace Home Folder")).toBeInTheDocument();
    expect(screen.getByText("~/CapyEditHome")).toHaveAttribute("title", "~/CapyEditHome");
    expect(screen.getByText("2 projects · 5 notes")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset Default" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Choose Folder…" }));
    expect(onChooseHomeFolder).toHaveBeenCalledTimes(1);

    rerender(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        homeFolderPath="/Users/tester/Notes/CustomHome"
        isCustomHomeFolder={true}
        projectCount={1}
        noteCount={1}
        workspaceError="Permission denied"
        onChooseHomeFolder={onChooseHomeFolder}
        onResetHomeFolder={onResetHomeFolder}
      />,
    );

    expect(screen.getByText("/Users/tester/Notes/CustomHome")).toHaveAttribute(
      "title",
      "/Users/tester/Notes/CustomHome",
    );
    expect(screen.getByText("1 project · 1 note")).toBeInTheDocument();
    expect(screen.getByText("Permission denied")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset Default" }));
    expect(onResetHomeFolder).toHaveBeenCalledTimes(1);
  });

  it("disables Choose Folder… button when onChooseHomeFolder is omitted", () => {
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        homeFolderPath="~/CapyEditHome"
        onChooseHomeFolder={undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Choose Folder…" })).toBeDisabled();
  });

  it("matches General category when searching workspace keywords", () => {
    render(<AISettingsPanel {...baseProps} initialCategory="general" />);
    const searchInput = screen.getByPlaceholderText("Search");

    for (const keyword of ["home", "folder", "workspace", "projects"]) {
      fireEvent.change(searchInput, { target: { value: keyword } });
      expect(screen.getByRole("button", { name: /General/i })).toBeInTheDocument();
    }
  });

  it("uses fade animation instead of zoom when opening", () => {
    render(<AISettingsPanel {...baseProps} initialCategory="general" />);
    const dialog = screen.getByRole("dialog", { name: "Settings" });
    const backdrop = dialog.parentElement as HTMLElement;
    expect(backdrop.className).toContain("animate-fade-enter");
    expect(backdrop.className).not.toContain("animate-pop-enter");
  });
});

describe("AISettingsPanel Ollama Inline Writing Assist section", () => {
  it("renders toggle, model selector, writing mode buttons, and delay slider", () => {
    const onToggle = vi.fn();
    const onSelectModel = vi.fn();
    const onSelectMode = vi.fn();
    const onChangeDelay = vi.fn();

    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="ollama"
        connectionStatus="connected"
        models={["llama3.2", "qwen2.5:1.5b"]}
        selectedModel="llama3.2"
        autocompleteEnabled={true}
        autocompleteModel=""
        autocompleteMode="auto"
        autocompleteDelayMs={600}
        onToggleAutocomplete={onToggle}
        onSelectAutocompleteModel={onSelectModel}
        onSelectAutocompleteMode={onSelectMode}
        onChangeAutocompleteDelayMs={onChangeDelay}
      />,
    );

    expect(screen.getByText("Inline Writing Assist")).toBeInTheDocument();

    const toggle = screen.getByTestId("toggle-inline-autocomplete-btn");
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);

    const modelSelect = screen.getByTestId("autocomplete-model-select");
    fireEvent.change(modelSelect, { target: { value: "qwen2.5:1.5b" } });
    expect(onSelectModel).toHaveBeenCalledWith("qwen2.5:1.5b");

    fireEvent.click(screen.getByRole("button", { name: "Academic" }));
    expect(onSelectMode).toHaveBeenCalledWith("academic");

    const delaySlider = screen.getByTestId("autocomplete-delay-slider");
    expect(delaySlider).toHaveAttribute("max", "5000");
    fireEvent.change(delaySlider, { target: { value: "5000" } });
    expect(onChangeDelay).toHaveBeenCalledWith(5000);
  });

  it("renders on-demand Grammar & spelling note inside Inline Writing Assist", () => {
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="ollama"
        connectionStatus="connected"
        models={["llama3.2"]}
        selectedModel="llama3.2"
      />,
    );

    const note = screen.getByTestId("grammar-ondemand-note");
    expect(note).toHaveTextContent("Grammar & spelling check");
    expect(note).toHaveTextContent("⌘⇧G");
  });
});
