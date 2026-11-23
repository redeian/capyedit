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
} from "lucide-react";
import {
  REVIEW_CATEGORIES,
  type GrammarSuggestion,
  type ReviewCategory,
} from "../lib/grammarAssist";
import { WRITING_MODES, type WritingMode } from "../lib/writingAutocomplete";

export interface GrammarReviewPanelProps {
  suggestions: GrammarSuggestion[];
  activeSuggestionId: string | null;
  isChecking: boolean;
  hasChecked: boolean;
  progress: { checked: number; total: number };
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
  const [activeFilter, setActiveFilter] = useState<ReviewCategory | "all">("all");
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const countsByCategory = useMemo(() => {
    const counts: Record<ReviewCategory, number> = {
      grammar: 0,
      style: 0,
    };
    for (const s of suggestions) {
      counts[s.category] = (counts[s.category] || 0) + 1;
    }
    return counts;
  }, [suggestions]);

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

  return (
    <div className="flex flex-col h-full bg-transparent text-text-primary select-none">
      {/* Header */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-border/70 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-accent-soft flex items-center justify-center shrink-0">
              <SpellCheck size={14} className="text-accent" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold tracking-tight text-text-primary truncate">
                Grammar &amp; Style
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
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
                onClick={onCheck}
                className="p-1.5 rounded-full text-text-muted hover:bg-hover-bg hover:text-text-primary transition-all active:scale-95 cursor-pointer"
                title="Check draft (⌘⇧G)"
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

        {/* Live Sentence-by-Sentence Progress */}
        {isChecking && (
          <div
            data-testid="grammar-panel-progress"
            className="space-y-1.5 pt-0.5"
          >
            <div className="flex items-center justify-between text-[11px] text-text-secondary">
              <span>
                Checking sentence {Math.min(progress.checked + 1, Math.max(1, progress.total))} of{" "}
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
          {REVIEW_CATEGORIES.map((cat) => {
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
                Scan your draft sentence by sentence for grammar fixes and natural style consistent with your document.
              </p>
            </div>
            <button
              type="button"
              data-testid="grammar-panel-start-btn"
              onClick={onCheck}
              className="px-3.5 py-1.5 rounded-xl bg-accent text-white text-xs font-medium hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
            >
              Check Draft
            </button>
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
              onClick={onCheck}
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
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${cat.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${cat.dotClass}`} />
                    {cat.label}
                  </span>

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
                <div className="text-xs leading-snug break-words">
                  <span className="line-through text-text-muted mr-1.5">
                    {s.original}
                  </span>
                  <span className="text-text-muted mr-1.5">→</span>
                  <span className="font-semibold text-accent">
                    {s.replacement}
                  </span>
                </div>

                {/* Reason */}
                <p className="text-[11px] text-text-secondary leading-relaxed">
                  {s.reason}
                </p>

                {/* Sentence Context Preview */}
                {s.sentenceText && (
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
                    <span>Apply</span>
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
