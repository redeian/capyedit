import { useState, useEffect, useRef, useMemo, memo } from "react";
import {
  SpellCheck,
  RefreshCw,
  Square,
  Settings,
  X,
  Check,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Wand2,
  ArrowUpDown,
} from "lucide-react";
import {
  REVIEW_CATEGORIES,
  type GrammarSuggestion,
  type ReviewCategory,
  type ReviewDisplayMode,
} from "../lib/grammarAssist";
import { REFINE_PRESETS, type RefinePresetId } from "../lib/aiRefine";
import { WRITING_MODES, type WritingMode } from "../lib/writingAutocomplete";
import type { RefineRequest } from "../hooks/useGrammarAssist";

export type ReviewPanelMode = "grammar" | "refine";

export interface GrammarReviewPanelProps {
  suggestions: GrammarSuggestion[];
  activeSuggestionId: string | null;
  isChecking: boolean;
  hasChecked: boolean;
  progress: { checked: number; total: number };
  reviewTaskLabel?: string;
  hasSelection?: boolean;
  displayMode?: ReviewDisplayMode;
  onChangeDisplayMode?: (mode: ReviewDisplayMode) => void;
  onRefine?: (request: RefineRequest) => void;
  ollamaConnected: boolean;
  ollamaModel: string;
  ollamaModels: string[];
  onSelectOllamaModel: (model: string) => void;
  writingMode: WritingMode;
  onChangeWritingMode: (mode: WritingMode) => void;
  onCheck: () => void;
  onCancel: () => void;
  onSelectSuggestion: (id: string) => void;
  onApplySuggestion: (id: string) => void;
  onDismissSuggestion: (id: string) => void;
  onApplyAll: (category: ReviewCategory | "all") => void;
  onClearAll: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const CATEGORY_MAP = new Map(REVIEW_CATEGORIES.map((c) => [c.id, c]));

export const GrammarReviewPanel = memo(function GrammarReviewPanel({
  suggestions,
  activeSuggestionId,
  isChecking,
  hasChecked,
  progress,
  reviewTaskLabel = "Checking sentence",
  hasSelection = false,
  displayMode = "track",
  onChangeDisplayMode,
  onRefine,
  ollamaConnected,
  ollamaModel,
  ollamaModels,
  onSelectOllamaModel,
  writingMode,
  onChangeWritingMode,
  onCheck,
  onCancel,
  onSelectSuggestion,
  onApplySuggestion,
  onDismissSuggestion,
  onApplyAll,
  onClearAll,
  onOpenSettings,
  onClose,
}: GrammarReviewPanelProps) {
  const [panelMode, setPanelMode] = useState<ReviewPanelMode>("grammar");
  const [customInstruction, setCustomInstruction] = useState("");
  const [activeFilter, setActiveFilter] = useState<ReviewCategory | "all">("all");
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const countsByCategory = useMemo(() => {
    const counts: Record<ReviewCategory, number> = {
      grammar: 0,
      style: 0,
      rewrite: 0,
      reorder: 0,
    };
    for (const s of suggestions) {
      counts[s.category] = (counts[s.category] || 0) + 1;
    }
    return counts;
  }, [suggestions]);

  const visibleCategories = useMemo(() => {
    return REVIEW_CATEGORIES.filter((cat) => {
      if (cat.id === "grammar" || cat.id === "style") return true;
      return panelMode === "refine" || countsByCategory[cat.id] > 0;
    });
  }, [panelMode, countsByCategory]);

  const filteredSuggestions = useMemo(() => {
    if (activeFilter === "all") return suggestions;
    return suggestions.filter((s) => s.category === activeFilter);
  }, [suggestions, activeFilter]);

  // Reset filter to "all" if the currently filtered category empties out while other suggestions remain
  useEffect(() => {
    if (
      activeFilter !== "all" &&
      filteredSuggestions.length === 0 &&
      suggestions.length > 0
    ) {
      setActiveFilter("all");
    }
  }, [activeFilter, filteredSuggestions.length, suggestions.length]);

  // Scroll the active card smoothly into view when user clicks an underline in the editor
  useEffect(() => {
    if (!activeSuggestionId) return;
    const el = cardRefs.current.get(activeSuggestionId);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeSuggestionId]);

  const progressPct =
    progress.total > 0
      ? Math.min(100, Math.round((progress.checked / progress.total) * 100))
      : 0;

  const handleRunPreset = (presetId: RefinePresetId) => {
    if (!onRefine || isChecking) return;
    onRefine({ preset: presetId });
  };

  const handleRunCustomRefine = () => {
    if (!onRefine || isChecking) return;
    const trimmed = customInstruction.trim();
    onRefine(trimmed ? { instruction: trimmed } : { preset: "polish" });
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-text-primary select-none">
      {/* Header */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-border/70 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-accent-soft flex items-center justify-center shrink-0">
              {panelMode === "refine" ? (
                <Wand2 size={14} className="text-accent" />
              ) : (
                <SpellCheck size={14} className="text-accent" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold tracking-tight text-text-primary truncate">
                {onRefine ? "Review & Refine" : "Grammar & Style"}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {onChangeDisplayMode && (
              <button
                type="button"
                data-testid="review-display-mode-toggle"
                onClick={() =>
                  onChangeDisplayMode(displayMode === "track" ? "clean" : "track")
                }
                className="px-2 py-0.5 mr-0.5 rounded-full border border-border/80 bg-surface/80 hover:bg-hover-bg text-[10px] font-semibold text-text-secondary transition-colors cursor-pointer"
                title={
                  displayMode === "track"
                    ? "Switch to Clean underline view"
                    : "Switch to Track Changes view"
                }
              >
                {displayMode === "track" ? "Track" : "Clean"}
              </button>
            )}
            {isChecking ? (
              <button
                type="button"
                data-testid="grammar-panel-cancel-btn"
                onClick={onCancel}
                className="p-1.5 rounded-full text-red-500 hover:bg-hover-bg transition-all active:scale-95 cursor-pointer"
                title="Stop review"
              >
                <Square size={12} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="grammar-panel-check-btn"
                onClick={panelMode === "refine" ? handleRunCustomRefine : onCheck}
                className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
                title={
                  panelMode === "refine"
                    ? "Run AI Refine"
                    : "Check draft (⌘⇧G)"
                }
              >
                <RefreshCw size={13} />
              </button>
            )}
            <button
              type="button"
              data-testid="grammar-panel-settings-btn"
              onClick={onOpenSettings}
              className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
              title="Ollama Settings"
            >
              <Settings size={13} />
            </button>
            <button
              type="button"
              data-testid="grammar-panel-close-btn"
              onClick={onClose}
              className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
              title="Close panel (⌘⇧G)"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Mode Switcher: Grammar | AI Refine */}
        {onRefine && (
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-hover-bg/80 border border-border/60">
            <button
              type="button"
              data-testid="review-mode-grammar"
              onClick={() => setPanelMode("grammar")}
              className={`h-6 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                panelMode === "grammar"
                  ? "bg-surface text-text-primary shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Grammar
            </button>
            <button
              type="button"
              data-testid="review-mode-refine"
              onClick={() => setPanelMode("refine")}
              className={`h-6 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                panelMode === "refine"
                  ? "bg-surface text-text-primary shadow-2xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              AI Refine
            </button>
          </div>
        )}

        {/* Row 2: Connection dot + Ollama model + Writing Mode */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
              ollamaConnected
                ? "bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.18)]"
                : "bg-slate-400"
            }`}
            title={ollamaConnected ? "Ollama connected" : "Ollama offline"}
          />
          <select
            data-testid="grammar-panel-model-select"
            aria-label="Ollama model"
            value={ollamaModel}
            onChange={(e) => onSelectOllamaModel(e.target.value)}
            disabled={!ollamaConnected || ollamaModels.length === 0}
            className="flex-1 min-w-0 h-7 px-2 rounded-full border border-border/80 bg-surface/80 hover:bg-surface text-[11px] font-medium text-text-primary outline-none focus:border-accent transition-colors truncate cursor-pointer disabled:opacity-50"
          >
            {ollamaModels.length > 0 ? (
              ollamaModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))
            ) : (
              <option value="">
                {ollamaConnected ? "No models" : "Ollama offline"}
              </option>
            )}
          </select>

          <select
            data-testid="grammar-panel-mode-select"
            aria-label="Writing mode"
            value={writingMode}
            onChange={(e) => onChangeWritingMode(e.target.value as WritingMode)}
            className="h-7 px-2 rounded-full border border-border/80 bg-surface/80 hover:bg-surface text-[11px] font-medium text-text-primary outline-none focus:border-accent transition-colors cursor-pointer shrink-0"
          >
            {WRITING_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* AI Refine Controls */}
        {onRefine && panelMode === "refine" && (
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="text-text-muted font-medium">Scope</span>
              <span className="px-1.5 py-0.5 rounded-full bg-accent-soft text-accent font-semibold">
                {hasSelection ? "Selection" : "Full Draft"}
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {REFINE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`refine-preset-${preset.id}`}
                  disabled={isChecking || !ollamaConnected}
                  onClick={() => handleRunPreset(preset.id)}
                  title={preset.description}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border/80 bg-surface/80 hover:bg-accent-soft hover:border-accent/40 hover:text-accent text-[11px] font-medium text-text-secondary transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {preset.allowReorder && <ArrowUpDown size={10} />}
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="refine-instruction-input"
                value={customInstruction}
                onChange={(e) => setCustomInstruction(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleRunCustomRefine();
                  }
                }}
                placeholder="Custom refinement instruction…"
                disabled={isChecking}
                className="flex-1 min-w-0 h-7 px-2.5 rounded-lg border border-border/80 bg-surface/80 text-[11px] text-text-primary placeholder:text-text-muted outline-none focus:border-accent transition-colors disabled:opacity-50"
              />
              <button
                type="button"
                data-testid="refine-run-btn"
                disabled={isChecking || !ollamaConnected}
                onClick={handleRunCustomRefine}
                className="h-7 px-2.5 rounded-lg bg-accent text-white text-[11px] font-medium hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                Refine
              </button>
            </div>
          </div>
        )}

        {/* Live Sentence/Section Progress */}
        {isChecking && (
          <div
            data-testid="grammar-panel-progress"
            className="space-y-1.5 pt-0.5"
          >
            <div className="flex items-center justify-between text-[11px] text-text-secondary">
              <span>
                {reviewTaskLabel}{" "}
                {Math.min(progress.checked + 1, Math.max(1, progress.total))} of{" "}
                {progress.total}…
              </span>
              <span className="font-mono tabular-nums text-[10px] text-text-muted">
                {progressPct}%
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-hover-bg overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <button
            type="button"
            data-testid="grammar-filter-all"
            onClick={() => setActiveFilter("all")}
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
              activeFilter === "all"
                ? "bg-accent-soft text-accent"
                : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
            }`}
          >
            All{suggestions.length > 0 ? ` ${suggestions.length}` : ""}
          </button>
          {visibleCategories.map((cat) => {
            const count = countsByCategory[cat.id];
            const active = activeFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`grammar-filter-${cat.id}`}
                onClick={() => setActiveFilter(cat.id)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-surface text-text-primary shadow-2xs ring-1 ring-border"
                    : "text-text-muted hover:text-text-primary hover:bg-hover-bg"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${cat.dotClass}`} />
                <span>{cat.label}</span>
                {count > 0 && (
                  <span className="text-[10px] font-mono tabular-nums opacity-75">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body: Cards or Empty/Status States */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 select-text">
        {!ollamaConnected && suggestions.length === 0 && !isChecking ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 space-y-3">
            <div className="w-10 h-10 rounded-2xl bg-hover-bg flex items-center justify-center">
              <AlertCircle size={18} className="text-text-muted" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-text-primary">
                Ollama is offline
              </div>
              <p className="text-[11px] text-text-muted leading-relaxed">
                Connect your local Ollama server in Settings to review grammar and style.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl bg-accent text-white text-xs font-medium hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
            >
              Open Ollama Settings
            </button>
          </div>
        ) : !hasChecked && suggestions.length === 0 && !isChecking ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 space-y-3">
            <div className="w-10 h-10 rounded-2xl bg-accent-soft flex items-center justify-center">
              <Sparkles size={18} className="text-accent" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-text-primary">
                Ready to review
              </div>
              <p className="text-[11px] text-text-muted leading-relaxed">
                {panelMode === "refine"
                  ? "Pick a preset or enter a custom instruction above to see track-changes edits right in the editor."
                  : "Scan your draft sentence by sentence for grammar fixes and natural style consistent with your document."}
              </p>
            </div>
            {panelMode === "grammar" && (
              <button
                type="button"
                data-testid="grammar-panel-start-btn"
                onClick={onCheck}
                className="px-3.5 py-1.5 rounded-xl bg-accent text-white text-xs font-medium hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
              >
                Check Draft
              </button>
            )}
          </div>
        ) : hasChecked && suggestions.length === 0 && !isChecking ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 space-y-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 flex items-center justify-center">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-semibold text-text-primary">
                Looking great
              </div>
              <p className="text-[11px] text-text-muted leading-relaxed">
                No grammar or style issues found.
              </p>
            </div>
            <button
              type="button"
              onClick={panelMode === "refine" ? handleRunCustomRefine : onCheck}
              className="px-3 py-1.5 rounded-xl bg-hover-bg hover:bg-active-bg text-text-primary text-xs font-medium transition-colors cursor-pointer"
            >
              Check Again
            </button>
          </div>
        ) : filteredSuggestions.length === 0 && !isChecking ? (
          <div className="py-10 text-center text-xs text-text-muted">
            No {CATEGORY_MAP.get(activeFilter as ReviewCategory)?.label ?? ""}{" "}
            suggestions.
          </div>
        ) : (
          filteredSuggestions.map((s) => {
            const cat = CATEGORY_MAP.get(s.category) ?? REVIEW_CATEGORIES[0];
            const isActive = s.id === activeSuggestionId;
            const kind = s.kind ?? "inline";
            const isPureInsert = kind === "inline" && s.original === "";
            const isPureDelete = kind === "inline" && s.replacement === "";

            return (
              <div
                key={s.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(s.id, el);
                  else cardRefs.current.delete(s.id);
                }}
                data-testid="grammar-card"
                data-active={isActive ? "true" : "false"}
                onClick={() => onSelectSuggestion(s.id)}
                className={`rounded-2xl border p-2.5 space-y-1.5 transition-all cursor-pointer ${
                  isActive
                    ? "border-accent/55 bg-surface shadow-sm ring-1 ring-accent/20"
                    : "border-border/80 bg-surface/70 hover:bg-surface"
                }`}
              >
                {/* Card Header: Category pill + Dismiss */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${cat.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${cat.dotClass}`} />
                      {cat.label}
                    </span>
                    {s.presetLabel && (
                      <span className="text-[10px] text-text-muted truncate">
                        {s.presetLabel}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="grammar-card-dismiss-btn"
                    aria-label="Ignore suggestion"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDismissSuggestion(s.id);
                    }}
                    title="Ignore suggestion"
                    className="p-1 rounded-full text-text-muted hover:text-text-primary hover:bg-hover-bg transition-colors cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>

                {/* Diff */}
                {kind === "reorder" ? (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-accent">
                      {s.original} → {s.replacement}
                    </div>
                    {s.reorderItems && (
                      <div className="space-y-0.5 border-l-2 border-border pl-2">
                        {[...s.reorderItems]
                          .sort((a, b) => a.newIndex - b.newIndex)
                          .map((item) => (
                            <div
                              key={`${item.originalIndex}-${item.newIndex}`}
                              className="text-[10.5px] text-text-secondary truncate"
                            >
                              <span className="font-mono font-semibold mr-1 text-text-muted">
                                #{item.originalIndex + 1}→#{item.newIndex + 1}
                              </span>
                              {item.preview}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                ) : kind === "block" ? (
                  <div className="space-y-1 text-xs leading-snug break-words">
                    <div className="line-through text-text-muted line-clamp-2">
                      {s.original}
                    </div>
                    <div className="font-medium text-accent whitespace-pre-wrap line-clamp-4">
                      {s.replacement}
                    </div>
                  </div>
                ) : isPureInsert ? (
                  <div className="text-xs leading-snug break-words">
                    <span className="text-[10.5px] text-text-muted mr-1.5">
                      Insert:
                    </span>
                    <span className="font-semibold text-accent">
                      {s.replacement}
                    </span>
                  </div>
                ) : isPureDelete ? (
                  <div className="text-xs leading-snug break-words">
                    <span className="text-[10.5px] text-text-muted mr-1.5">
                      Delete:
                    </span>
                    <span className="line-through text-text-muted">
                      {s.original}
                    </span>
                  </div>
                ) : (
                  <div className="text-xs leading-snug break-words">
                    <span className="line-through text-text-muted mr-1.5">
                      {s.original}
                    </span>
                    <span className="text-text-muted mr-1.5">→</span>
                    <span className="font-semibold text-accent">
                      {s.replacement}
                    </span>
                  </div>
                )}

                {/* Reason */}
                <p className="text-[11px] text-text-secondary leading-relaxed">
                  {s.reason}
                </p>

                {/* Sentence Context Preview (inline only) */}
                {kind === "inline" && s.sentenceText && (
                  <p className="text-[10.5px] text-text-muted/85 italic line-clamp-2 border-l-2 border-border pl-2">
                    {s.sentenceText}
                  </p>
                )}

                {/* Apply Row */}
                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    data-testid="grammar-card-apply-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onApplySuggestion(s.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent text-white text-[11px] font-medium hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
                  >
                    <Check size={11} />
                    <span>{kind === "reorder" ? "Accept Order" : "Apply"}</span>
                  </button>
                  {isActive && (
                    <span className="text-[10px] font-mono text-text-muted">
                      ⌥↵ to apply
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      {filteredSuggestions.length > 0 && (
        <div className="px-3.5 py-2.5 border-t border-border/70 flex items-center justify-between gap-2 shrink-0 bg-transparent">
          <button
            type="button"
            data-testid="grammar-panel-fix-all-btn"
            onClick={() => onApplyAll(activeFilter)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-white text-xs font-medium hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Check size={13} />
            <span>
              Fix All ({filteredSuggestions.length})
            </span>
          </button>
          <button
            type="button"
            data-testid="grammar-panel-clear-btn"
            onClick={onClearAll}
            className="px-3 py-1.5 rounded-xl bg-hover-bg hover:bg-active-bg text-text-secondary hover:text-text-primary text-xs font-medium transition-colors cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
});
