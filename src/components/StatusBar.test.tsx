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

  it("keeps the footer uncluttered behind a single AI Assist capsule and opens unified popover controls", () => {
    const onToggleAutocomplete = vi.fn();
    const onChangeMode = vi.fn();
    const onChangeDelay = vi.fn();
    const onCheckGrammar = vi.fn();
    const onApplyAll = vi.fn();
    const onClearGrammar = vi.fn();
    const onSelectModel = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <StatusBar
        content="Drafting a paper"
        isMarkdown={true}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        autocompleteEnabled={true}
        autocompleteMode="academic"
        autocompleteDelayMs={1500}
        ollamaConnected={true}
        onToggleAutocomplete={onToggleAutocomplete}
        onChangeAutocompleteMode={onChangeMode}
        onChangeAutocompleteDelayMs={onChangeDelay}
        grammarSuggestionCount={2}
        onCheckGrammar={onCheckGrammar}
        onApplyAllGrammarFixes={onApplyAll}
        onClearGrammarSuggestions={onClearGrammar}
        ollamaModels={["llama3.2", "qwen2.5:1.5b"]}
        selectedOllamaModel="llama3.2"
        onSelectOllamaModel={onSelectModel}
        onOpenOllamaSettings={onOpenSettings}
      />
    );

    // Before opening, only the single compact AI Assist trigger pill is shown
    const triggerBtn = screen.getByTestId("statusbar-ai-assist-btn");
    expect(triggerBtn.textContent).toContain("AI Assist");
    expect(triggerBtn.textContent).toContain("2 fixes");
    expect(screen.getByTestId("statusbar-ai-assist-dot")).toHaveClass("bg-green-500");
    expect(screen.queryByTestId("statusbar-ai-assist-popover")).not.toBeInTheDocument();

    // Open unified Liquid Glass popover
    fireEvent.click(triggerBtn);
    expect(triggerBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("statusbar-ai-assist-popover")).toBeInTheDocument();

    // Inline Autocomplete toggle
    const autocompleteSwitch = screen.getByTestId("autocomplete-toggle-btn");
    expect(autocompleteSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(autocompleteSwitch);
    expect(onToggleAutocomplete).toHaveBeenCalledTimes(1);

    // Writing mode segmented buttons
    fireEvent.click(screen.getByTestId("autocomplete-mode-option-concise"));
    expect(onChangeMode).toHaveBeenCalledWith("concise");

    // Trigger delay slider up to 5000ms (5s)
    const delaySlider = screen.getByTestId("statusbar-delay-slider");
    expect(delaySlider).toHaveAttribute("max", "5000");
    expect(screen.getByTestId("statusbar-ai-assist-popover").textContent).toContain("1.5s");
    fireEvent.change(delaySlider, { target: { value: "3500" } });
    expect(onChangeDelay).toHaveBeenCalledWith(3500);

    // On-demand Grammar controls
    fireEvent.click(screen.getByTestId("grammar-check-btn"));
    expect(onCheckGrammar).toHaveBeenCalledTimes(1);

    fireEvent.click(triggerBtn);
    fireEvent.click(screen.getByTestId("grammar-fix-all-btn"));
    expect(onApplyAll).toHaveBeenCalledTimes(1);

    fireEvent.click(triggerBtn);
    fireEvent.click(screen.getByTestId("grammar-clear-btn"));
    expect(onClearGrammar).toHaveBeenCalledTimes(1);

    // Ollama model selector
    fireEvent.click(triggerBtn);
    fireEvent.click(screen.getByTestId("statusbar-model-option-qwen2.5:1.5b"));
    expect(onSelectModel).toHaveBeenCalledWith("qwen2.5:1.5b");

    // Settings shortcut
    fireEvent.click(screen.getByTestId("statusbar-ollama-settings-btn"));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(triggerBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("shows muted dot when AI Writing Assist is off even if Ollama is connected, and hides pill for non-markdown files", () => {
    const onOpenSettings = vi.fn();
    const { rerender } = render(
      <StatusBar
        content="Drafting"
        isMarkdown={true}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        autocompleteEnabled={false}
        ollamaConnected={true}
        onCheckGrammar={vi.fn()}
        ollamaModels={["llama3.2"]}
        selectedOllamaModel="llama3.2"
        onSelectOllamaModel={vi.fn()}
        onOpenOllamaSettings={onOpenSettings}
      />
    );

    const triggerBtn = screen.getByTestId("statusbar-ai-assist-btn");
    expect(triggerBtn.textContent).toContain("Off");
    expect(screen.getByTestId("statusbar-ai-assist-dot")).toHaveClass("bg-text-muted/40");
    expect(screen.getByTestId("statusbar-ai-assist-dot")).not.toHaveClass("bg-green-500");

    rerender(
      <StatusBar
        content="Drafting"
        isMarkdown={true}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        autocompleteEnabled={false}
        ollamaConnected={false}
        onCheckGrammar={vi.fn()}
        ollamaModels={[]}
        selectedOllamaModel=""
        onSelectOllamaModel={vi.fn()}
        onOpenOllamaSettings={onOpenSettings}
      />
    );

    expect(screen.getByTestId("statusbar-ai-assist-dot")).toHaveClass("bg-text-muted/40");
    fireEvent.click(triggerBtn);
    expect(screen.getByText("Connect to Ollama in Settings to load models")).toBeInTheDocument();

    rerender(
      <StatusBar
        content="const a = 1;"
        isMarkdown={false}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        autocompleteEnabled={true}
        onCheckGrammar={vi.fn()}
        ollamaModels={["llama3.2"]}
        selectedOllamaModel="llama3.2"
      />
    );

    expect(screen.queryByTestId("statusbar-ai-assist-btn")).not.toBeInTheDocument();
  });

  it("shows prose word count, line count, and AI Assist capsule for LaTeX (.tex) files", () => {
    render(
      <StatusBar
        content={`\\begin{document}\n\\section{Intro}\nWe test \\cite{a2024} clearly.\n\\end{document}`}
        isMarkdown={false}
        isLatex={true}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
        autocompleteEnabled={true}
        ollamaConnected={true}
        onCheckGrammar={vi.fn()}
        ollamaModels={["llama3.2"]}
        selectedOllamaModel="llama3.2"
      />,
    );

    const stats = screen.getByTestId("status-bar-stats");
    expect(stats.textContent).toContain("4 words");
    expect(stats.textContent).toContain("4 lines");
    expect(screen.getByTestId("statusbar-ai-assist-btn")).toBeInTheDocument();
  });

  it("renders Word Wrap toggle pill when showWordWrapToggle is true", () => {
    const onToggleWordWrap = vi.fn();
    render(
      <StatusBar
        content="hello"
        isMarkdown={false}
        isLatex={true}
        wordWrap={true}
        showWordWrapToggle={true}
        onToggleWordWrap={onToggleWordWrap}
        zoom={100}
        onZoomChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetZoom={vi.fn()}
      />,
    );

    const wrapBtn = screen.getByTestId("statusbar-word-wrap-btn");
    expect(wrapBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(wrapBtn);
    expect(onToggleWordWrap).toHaveBeenCalledTimes(1);
  });
});
