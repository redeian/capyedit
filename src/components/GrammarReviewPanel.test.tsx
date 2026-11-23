import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GrammarReviewPanel } from "./GrammarReviewPanel";
import type { GrammarSuggestion } from "../lib/grammarAssist";

const sampleSuggestions: GrammarSuggestion[] = [
  {
    id: "1:6:shows:show",
    from: 1,
    to: 6,
    category: "grammar",
    original: "shows",
    replacement: "show",
    reason: "Subject-verb agreement",
    sentenceText: "The results shows a clear gain.",
  },
  {
    id: "40:50:really big:substantial",
    from: 40,
    to: 50,
    category: "style",
    original: "really big",
    replacement: "substantial",
    reason: "Natural formal academic register",
    sentenceText: "This creates a really big gap.",
  },
];

function renderPanel(overrides: Partial<React.ComponentProps<typeof GrammarReviewPanel>> = {}) {
  return render(
    <GrammarReviewPanel
      suggestions={sampleSuggestions}
      activeSuggestionId="1:6:shows:show"
      isChecking={false}
      hasChecked={true}
      progress={{ checked: 4, total: 4 }}
      ollamaConnected={true}
      ollamaModel="qwen2.5:1.5b"
      ollamaModels={["llama3.2", "qwen2.5:1.5b"]}
      onSelectOllamaModel={vi.fn()}
      writingMode="academic"
      onChangeWritingMode={vi.fn()}
      onCheck={vi.fn()}
      onCancel={vi.fn()}
      onSelectSuggestion={vi.fn()}
      onApplySuggestion={vi.fn()}
      onDismissSuggestion={vi.fn()}
      onApplyAll={vi.fn()}
      onClearAll={vi.fn()}
      onOpenSettings={vi.fn()}
      onClose={vi.fn()}
      {...overrides}
    />,
  );
}

describe("GrammarReviewPanel", () => {
  it("renders categorized cards, filters by category, and applies/ignores/fixes all", () => {
    const onSelect = vi.fn();
    const onApply = vi.fn();
    const onDismiss = vi.fn();
    const onApplyAll = vi.fn();
    const onClearAll = vi.fn();

    renderPanel({
      onSelectSuggestion: onSelect,
      onApplySuggestion: onApply,
      onDismissSuggestion: onDismiss,
      onApplyAll,
      onClearAll,
    });

    expect(screen.getAllByTestId("grammar-card")).toHaveLength(2);
    expect(screen.getByTestId("grammar-panel-fix-all-btn")).toHaveTextContent(
      "Fix All (2)",
    );

    // Filter to Style
    fireEvent.click(screen.getByTestId("grammar-filter-style"));
    const filteredCards = screen.getAllByTestId("grammar-card");
    expect(filteredCards).toHaveLength(1);
    expect(filteredCards[0]).toHaveTextContent("substantial");
    expect(screen.getByTestId("grammar-panel-fix-all-btn")).toHaveTextContent(
      "Fix All (1)",
    );

    // Click card -> selects suggestion
    fireEvent.click(filteredCards[0]);
    expect(onSelect).toHaveBeenCalledWith("40:50:really big:substantial");

    // Click Apply -> applies suggestion without double-selecting
    fireEvent.click(screen.getByTestId("grammar-card-apply-btn"));
    expect(onApply).toHaveBeenCalledWith("40:50:really big:substantial");

    // Click Dismiss -> ignores suggestion
    fireEvent.click(screen.getByTestId("grammar-card-dismiss-btn"));
    expect(onDismiss).toHaveBeenCalledWith("40:50:really big:substantial");

    // Click Fix All -> passes active filter category
    fireEvent.click(screen.getByTestId("grammar-panel-fix-all-btn"));
    expect(onApplyAll).toHaveBeenCalledWith("style");

    // Click Clear
    fireEvent.click(screen.getByTestId("grammar-panel-clear-btn"));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it("shows live sentence-by-sentence progress bar and cancel button while checking", () => {
    const onCancel = vi.fn();
    renderPanel({
      suggestions: [],
      activeSuggestionId: null,
      isChecking: true,
      hasChecked: false,
      progress: { checked: 2, total: 5 },
      onCancel,
    });

    const progress = screen.getByTestId("grammar-panel-progress");
    expect(progress).toHaveTextContent("Checking sentence 3 of 5");
    expect(progress).toHaveTextContent("40%");

    fireEvent.click(screen.getByTestId("grammar-panel-cancel-btn"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("renders clean, ready, and offline empty states", () => {
    const onCheck = vi.fn();
    const onOpenSettings = vi.fn();

    const { rerender } = render(
      <GrammarReviewPanel
        suggestions={[]}
        activeSuggestionId={null}
        isChecking={false}
        hasChecked={false}
        progress={{ checked: 0, total: 0 }}
        ollamaConnected={true}
        ollamaModel="qwen2.5:1.5b"
        ollamaModels={["qwen2.5:1.5b"]}
        onSelectOllamaModel={vi.fn()}
        writingMode="auto"
        onChangeWritingMode={vi.fn()}
        onCheck={onCheck}
        onCancel={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onApplySuggestion={vi.fn()}
        onDismissSuggestion={vi.fn()}
        onApplyAll={vi.fn()}
        onClearAll={vi.fn()}
        onOpenSettings={onOpenSettings}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Ready to review")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("grammar-panel-start-btn"));
    expect(onCheck).toHaveBeenCalledTimes(1);

    rerender(
      <GrammarReviewPanel
        suggestions={[]}
        activeSuggestionId={null}
        isChecking={false}
        hasChecked={true}
        progress={{ checked: 3, total: 3 }}
        ollamaConnected={true}
        ollamaModel="qwen2.5:1.5b"
        ollamaModels={["qwen2.5:1.5b"]}
        onSelectOllamaModel={vi.fn()}
        writingMode="auto"
        onChangeWritingMode={vi.fn()}
        onCheck={onCheck}
        onCancel={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onApplySuggestion={vi.fn()}
        onDismissSuggestion={vi.fn()}
        onApplyAll={vi.fn()}
        onClearAll={vi.fn()}
        onOpenSettings={onOpenSettings}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Looking great")).toBeInTheDocument();

    rerender(
      <GrammarReviewPanel
        suggestions={[]}
        activeSuggestionId={null}
        isChecking={false}
        hasChecked={false}
        progress={{ checked: 0, total: 0 }}
        ollamaConnected={false}
        ollamaModel=""
        ollamaModels={[]}
        onSelectOllamaModel={vi.fn()}
        writingMode="auto"
        onChangeWritingMode={vi.fn()}
        onCheck={onCheck}
        onCancel={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onApplySuggestion={vi.fn()}
        onDismissSuggestion={vi.fn()}
        onApplyAll={vi.fn()}
        onClearAll={vi.fn()}
        onOpenSettings={onOpenSettings}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Ollama is offline")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Open Ollama Settings"));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
