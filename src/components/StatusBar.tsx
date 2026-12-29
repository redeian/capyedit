import { useMemo, useState, useRef, useEffect, memo } from "react";
import {
  Minus,
  Plus,
  Sparkles,
  SpellCheck,
  ChevronUp,
  Check,
  Settings,
  Loader2,
  WrapText,
} from "lucide-react";
import {
  WRITING_MODES,
  formatTriggerDelay,
  type WritingMode,
} from "../lib/writingAutocomplete";
import { countLatexProseWords } from "../lib/latex";
import { AnimatedPresence } from "./AnimatedPresence";

interface StatusBarProps {
  content: string;
  isMarkdown?: boolean;
  isLatex?: boolean;
  wordWrap?: boolean;
  onToggleWordWrap?: () => void;
  showWordWrapToggle?: boolean;
  zoom: number;
  onZoomChange: (val: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  autocompleteEnabled?: boolean;
  autocompleteMode?: WritingMode;
  autocompleteDelayMs?: number;
  autocompleteGenerating?: boolean;
  ollamaConnected?: boolean;
  onToggleAutocomplete?: () => void;
  onChangeAutocompleteMode?: (mode: WritingMode) => void;
  onChangeAutocompleteDelayMs?: (ms: number) => void;
  grammarChecking?: boolean;
  grammarSuggestionCount?: number;
  onCheckGrammar?: () => void;
  onCancelGrammarCheck?: () => void;
  onApplyAllGrammarFixes?: () => void;
  onClearGrammarSuggestions?: () => void;
  ollamaModels?: string[];
  selectedOllamaModel?: string;
  onSelectOllamaModel?: (model: string) => void;
  onOpenOllamaSettings?: () => void;
}

export const StatusBar = memo(function StatusBar({
  content,
  isMarkdown = true,
  isLatex = false,
  wordWrap = true,
  onToggleWordWrap,
  showWordWrapToggle = false,
  zoom,
  onZoomChange,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  autocompleteEnabled,
  autocompleteMode = "auto",
  autocompleteDelayMs = 600,
  autocompleteGenerating = false,
  ollamaConnected = false,
  onToggleAutocomplete,
  onChangeAutocompleteMode,
  onChangeAutocompleteDelayMs,
  grammarChecking = false,
  grammarSuggestionCount = 0,
  onCheckGrammar,
  onCancelGrammarCheck,
  onApplyAllGrammarFixes,
  onClearGrammarSuggestions,
  ollamaModels,
  selectedOllamaModel = "",
  onSelectOllamaModel,
  onOpenOllamaSettings,
}: StatusBarProps) {
  const [assistOpen, setAssistOpen] = useState(false);
  const assistMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!assistOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (assistMenuRef.current && !assistMenuRef.current.contains(target)) {
        setAssistOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAssistOpen(false);
      }
    };
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [assistOpen]);

  const stats = useMemo(() => {
    const text = content || "";
    const charCount = text.length;

    if (isLatex) {
      const words = countLatexProseWords(text);
      const lineCount = text.length === 0 ? 0 : (text.match(/\n/g) || []).length + 1;
      return `${words.toLocaleString()} ${words === 1 ? "word" : "words"}  ·  ${lineCount.toLocaleString()} ${lineCount === 1 ? "line" : "lines"}`;
    } else if (isMarkdown) {
      // Word count: split by whitespace, filter non-empty tokens
      const words = text.trim().split(/\s+/).filter(Boolean).length;
      return `${words.toLocaleString()} ${words === 1 ? "word" : "words"}  ·  ${charCount.toLocaleString()} ${charCount === 1 ? "character" : "characters"}`;
    } else {
      const lineCount = text.length === 0 ? 0 : (text.match(/\n/g) || []).length + 1;
      return `${lineCount.toLocaleString()} ${lineCount === 1 ? "line" : "lines"}  ·  ${charCount.toLocaleString()} ${charCount === 1 ? "character" : "characters"}`;
    }
  }, [content, isMarkdown, isLatex]);

  const showAssistPill =
    (isMarkdown || isLatex) &&
    (autocompleteEnabled !== undefined ||
      onCheckGrammar !== undefined ||
      ollamaModels !== undefined ||
      onSelectOllamaModel !== undefined);

  const isBusy = Boolean(autocompleteGenerating || grammarChecking);
  const isAnyActive = Boolean(autocompleteEnabled || grammarSuggestionCount > 0);
  const isAssistActive = Boolean(autocompleteEnabled && ollamaConnected);
  const hasModelSection =
    ollamaModels !== undefined || onSelectOllamaModel !== undefined;

  return (
    <footer
      data-testid="status-bar"
      className="h-8 bg-transparent text-[11px] text-text-muted flex items-center justify-between px-4 select-none shrink-0 z-20"
    >
      {/* Document Stats (Left) */}
      <div
        data-testid="status-bar-stats"
        className="font-mono tracking-tight text-text-muted truncate"
      >
        {stats}
      </div>

      {/* Right Controls: Word Wrap toggle, AI Assist Capsule, Zoom Controls */}
      <div className="flex items-center gap-2.5 shrink-0 ml-4">
        {showWordWrapToggle && onToggleWordWrap && (
          <button
            type="button"
            data-testid="statusbar-word-wrap-btn"
            aria-label="Toggle word wrap"
            aria-pressed={Boolean(wordWrap)}
            onClick={onToggleWordWrap}
            title="Toggle word wrap (⌥Z)"
            className={`liquid-glass-capsule h-6 rounded-full px-2 flex items-center gap-1 text-[11px] font-medium transition-all duration-150 ease-[var(--ease-spring)] active:scale-[0.96] cursor-pointer ${
              wordWrap ? "text-accent ring-1 ring-accent/25" : "text-text-muted"
            }`}
          >
            <WrapText size={11} />
            <span>Wrap</span>
          </button>
        )}
        {showAssistPill && (
          <div className="relative" ref={assistMenuRef}>
            <button
              type="button"
              data-testid="statusbar-ai-assist-btn"
              aria-label="AI Writing Assist"
              aria-expanded={assistOpen}
              onClick={() => setAssistOpen((v) => !v)}
              title="AI Writing Assist & Ollama settings"
              className={`liquid-glass-capsule h-6 rounded-full px-2 flex items-center gap-1.5 text-[11px] font-medium transition-all duration-150 ease-[var(--ease-spring)] active:scale-[0.96] cursor-pointer ${
                assistOpen ? "ring-1 ring-accent/30" : ""
              }`}
            >
              <span
                data-testid="statusbar-ai-assist-dot"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isAssistActive ? "bg-green-500" : "bg-text-muted/40"
                }`}
              />
              <Sparkles
                size={11}
                className={
                  isBusy
                    ? "animate-pulse text-accent"
                    : isAnyActive
                      ? "text-accent"
                      : "text-text-muted"
                }
              />
              <span
                className={isAnyActive ? "text-text-primary" : "text-text-muted"}
              >
                AI Assist
              </span>
              {grammarSuggestionCount > 0 ? (
                <span
                  data-testid="statusbar-grammar-count"
                  className="text-[10px] font-medium text-amber-600 dark:text-amber-400"
                >
                  · {grammarSuggestionCount}{" "}
                  {grammarSuggestionCount === 1 ? "fix" : "fixes"}
                </span>
              ) : !autocompleteEnabled ? (
                <span className="text-[10px] text-text-muted">Off</span>
              ) : (
                selectedOllamaModel && (
                  <span className="hidden sm:inline font-mono text-[10px] text-text-muted truncate max-w-[96px]">
                    · {selectedOllamaModel}
                  </span>
                )
              )}
              <ChevronUp
                size={10}
                className={`text-text-muted transition-transform duration-150 ${
                  assistOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <AnimatedPresence open={assistOpen} origin="bottom right">
              <div
                role="dialog"
                aria-label="AI Writing Assist"
                data-testid="statusbar-ai-assist-popover"
                className="absolute right-0 bottom-full mb-2 w-[296px] glass-pop rounded-[20px] p-3 z-50 space-y-3"
              >
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={13} className="text-accent" />
                    <span className="text-xs font-semibold text-text-primary">
                      AI Writing Assist
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10.5px] font-medium">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        ollamaConnected ? "bg-green-500" : "bg-text-muted/40"
                      }`}
                    />
                    <span
                      className={
                        ollamaConnected ? "text-green-600" : "text-text-muted"
                      }
                    >
                      {ollamaConnected ? "Connected" : "Offline"}
                    </span>
                  </div>
                </div>

                {/* Inline Autocomplete Toggle */}
                {autocompleteEnabled !== undefined && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-text-primary">
                        Inline Autocomplete
                      </div>
                      <div className="text-[10px] text-text-muted">
                        Ghost text · Tab to accept
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      data-testid="autocomplete-toggle-btn"
                      aria-checked={autocompleteEnabled}
                      onClick={onToggleAutocomplete}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        autocompleteEnabled ? "bg-accent" : "bg-border"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          autocompleteEnabled
                            ? "translate-x-4"
                            : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                )}

                {/* Writing Mode */}
                {onChangeAutocompleteMode && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Writing Mode
                    </div>
                    <div
                      className={`grid grid-cols-4 gap-1 bg-hover-bg rounded-xl p-0.5 transition-opacity ${
                        autocompleteEnabled === false ? "opacity-55" : ""
                      }`}
                    >
                      {WRITING_MODES.map((m) => {
                        const active = autocompleteMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={active}
                            data-testid={`autocomplete-mode-option-${m.id}`}
                            onClick={() => onChangeAutocompleteMode(m.id)}
                            title={m.description}
                            className={`px-1.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-surface text-accent shadow-xs"
                                : "text-text-muted hover:text-text-primary"
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Trigger Delay */}
                {onChangeAutocompleteDelayMs && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                        Trigger Delay
                      </span>
                      <span className="text-[10.5px] font-mono text-text-secondary px-1.5 py-0.5 rounded bg-hover-bg tabular-nums">
                        {formatTriggerDelay(autocompleteDelayMs)}
                      </span>
                    </div>
                    <input
                      type="range"
                      data-testid="statusbar-delay-slider"
                      aria-label="Trigger delay"
                      min={300}
                      max={5000}
                      step={100}
                      value={autocompleteDelayMs}
                      onChange={(e) =>
                        onChangeAutocompleteDelayMs(Number(e.target.value))
                      }
                      className="w-full macos-range"
                    />
                  </div>
                )}

                {/* On-Demand Grammar & Spelling Review */}
                {onCheckGrammar && (
                  <>
                    <div className="glass-pop-divider" />
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                          Grammar &amp; Spelling
                        </span>
                        <span className="text-[10px] text-text-muted">
                          On-demand
                        </span>
                      </div>

                      {grammarChecking ? (
                        <button
                          type="button"
                          data-testid="grammar-cancel-btn"
                          onClick={() => onCancelGrammarCheck?.()}
                          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-hover-bg hover:bg-active-bg text-text-primary text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Loader2 size={12} className="animate-spin text-accent" />
                          <span>Checking draft… (Cancel)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="grammar-check-btn"
                          onClick={() => {
                            setAssistOpen(false);
                            onCheckGrammar();
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-accent-soft text-accent hover:opacity-90 text-xs font-medium transition-opacity cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <SpellCheck size={13} />
                            <span>Grammar &amp; Style</span>
                          </span>
                          <kbd className="text-[10px] font-mono opacity-80">
                            ⌘⇧G
                          </kbd>
                        </button>
                      )}

                      {grammarSuggestionCount > 0 && (
                        <div className="flex items-center justify-between gap-2 px-1">
                          <span className="text-[11px] text-text-secondary">
                            {grammarSuggestionCount}{" "}
                            {grammarSuggestionCount === 1 ? "issue" : "issues"}{" "}
                            found
                          </span>
                          <div className="flex items-center gap-1.5">
                            {onApplyAllGrammarFixes && (
                              <button
                                type="button"
                                data-testid="grammar-fix-all-btn"
                                onClick={() => {
                                  setAssistOpen(false);
                                  onApplyAllGrammarFixes();
                                }}
                                className="px-2 py-0.5 rounded-lg bg-accent text-white text-[11px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                              >
                                Fix All
                              </button>
                            )}
                            {onClearGrammarSuggestions && (
                              <button
                                type="button"
                                data-testid="grammar-clear-btn"
                                onClick={() => {
                                  setAssistOpen(false);
                                  onClearGrammarSuggestions();
                                }}
                                className="px-2 py-0.5 rounded-lg bg-hover-bg text-text-muted hover:text-text-primary text-[11px] font-medium transition-colors cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Ollama Model Selector */}
                {hasModelSection && (
                  <>
                    <div className="glass-pop-divider" />
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                          Ollama Model
                        </span>
                        {onOpenOllamaSettings && (
                          <button
                            type="button"
                            data-testid="statusbar-ollama-settings-btn"
                            onClick={() => {
                              setAssistOpen(false);
                              onOpenOllamaSettings();
                            }}
                            className="flex items-center gap-1 text-[10.5px] font-medium text-text-muted hover:text-accent transition-colors cursor-pointer"
                          >
                            <Settings size={10} />
                            <span>Settings…</span>
                          </button>
                        )}
                      </div>

                      {ollamaConnected &&
                      ollamaModels &&
                      ollamaModels.length > 0 ? (
                        <div className="max-h-36 overflow-y-auto space-y-0.5 pr-0.5">
                          {ollamaModels.map((m) => {
                            const active = m === selectedOllamaModel;
                            return (
                              <button
                                key={m}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                data-testid={`statusbar-model-option-${m}`}
                                onClick={() => onSelectOllamaModel?.(m)}
                                className="glass-pop-item text-xs"
                              >
                                <span
                                  className={`font-mono text-[11px] truncate ${
                                    active
                                      ? "font-semibold text-accent"
                                      : "text-text-primary"
                                  }`}
                                >
                                  {m}
                                </span>
                                {active && (
                                  <Check
                                    size={12}
                                    className="ml-auto text-accent shrink-0"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-2 py-1.5 rounded-lg bg-hover-bg/60 text-[11px] text-text-muted">
                          {ollamaConnected
                            ? "No local models found"
                            : "Connect to Ollama in Settings to load models"}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </AnimatedPresence>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="zoom-out-btn"
            aria-label="Zoom out"
            onClick={onZoomOut}
            disabled={zoom <= 50}
            className="p-1 rounded-full text-text-muted hover:text-text-primary hover:bg-hover-bg hover:scale-110 active:scale-90 disabled:hover:scale-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all duration-150"
            title="Zoom out (⌘-)"
          >
            <Minus size={11} strokeWidth={2.5} />
          </button>

          <input
            type="range"
            data-testid="zoom-slider"
            aria-label="Editor zoom level"
            min={50}
            max={200}
            step={5}
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="w-20 md:w-28 macos-range"
            title={`Zoom: ${zoom}%`}
          />

          <button
            type="button"
            data-testid="zoom-in-btn"
            aria-label="Zoom in"
            onClick={onZoomIn}
            disabled={zoom >= 200}
            className="p-1 rounded-full text-text-muted hover:text-text-primary hover:bg-hover-bg hover:scale-110 active:scale-90 disabled:hover:scale-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all duration-150"
            title="Zoom in (⌘+)"
          >
            <Plus size={11} strokeWidth={2.5} />
          </button>

          <button
            type="button"
            data-testid="zoom-reset-btn"
            onClick={onResetZoom}
            className="min-w-[2.75rem] px-1.5 py-0.5 rounded-full text-center font-mono tabular-nums hover:text-text-primary hover:bg-hover-bg active:scale-90 transition-all duration-150 cursor-pointer"
            title="Reset zoom to 100% (⌘0)"
          >
            {zoom}%
          </button>
        </div>
      </div>
    </footer>
  );
});
