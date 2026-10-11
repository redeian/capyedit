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

  it("toggles the theme", () => {
    const onToggle = vi.fn();
    render(
      <AISettingsPanel
        {...baseProps}
        initialCategory="general"
        theme="light"
        onToggleTheme={onToggle}
      />,
    );
    fireEvent.click(screen.getByText("light"));
    expect(onToggle).toHaveBeenCalledTimes(1);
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
});
