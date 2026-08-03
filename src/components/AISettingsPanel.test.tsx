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
