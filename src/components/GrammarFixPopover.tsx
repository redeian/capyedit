import { useEffect, useLayoutEffect, useRef, useState, useCallback, memo } from "react";
import type { Editor } from "@tiptap/react";
import { Check, X } from "lucide-react";
import { REVIEW_CATEGORIES, type GrammarSuggestion } from "../lib/grammarAssist";

interface GrammarFixPopoverProps {
  editor: Editor | null;
  suggestion: GrammarSuggestion | null;
  activeIndex: number;
  totalCount: number;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  onApply: () => void;
  onApplyAll?: () => void;
  onDismiss: () => void;
}

const CATEGORY_MAP = new Map(REVIEW_CATEGORIES.map((c) => [c.id, c]));

export const GrammarFixPopover = memo(function GrammarFixPopover({
  editor,
  suggestion,
  activeIndex,
  totalCount,
  scrollRef,
  onApply,
  onApplyAll,
  onDismiss,
}: GrammarFixPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    maxWidth: number;
  } | null>(null);

  const updatePosition = useCallback(() => {
    if (!editor || editor.isDestroyed || !suggestion) {
      setCoords(null);
      return;
    }
    try {
      const pos = Math.min(suggestion.from, editor.state.doc.content.size);
      const rect = editor.view.coordsAtPos(pos);
      const containerRect = scrollRef?.current?.getBoundingClientRect();

      const margin = 12;
      const scrollbarGutter = containerRect ? 14 : 0;

      const boundsLeft = Math.max(
        margin,
        containerRect ? containerRect.left + margin : margin,
      );
      const boundsRight = Math.min(
        window.innerWidth - margin,
        containerRect
          ? containerRect.right - margin - scrollbarGutter
          : window.innerWidth - margin,
      );
      const boundsTop = Math.max(
        margin,
        containerRect ? containerRect.top + margin : margin,
      );
      const boundsBottom = Math.min(
        window.innerHeight - margin,
        containerRect ? containerRect.bottom - margin : window.innerHeight - margin,
      );

      const maxWidth = Math.max(220, Math.min(360, boundsRight - boundsLeft));
      const popoverWidth = popoverRef.current?.offsetWidth || maxWidth;
      const popoverHeight = popoverRef.current?.offsetHeight || 132;

      const fitsBelow = rect.bottom + 8 + popoverHeight <= boundsBottom;
      const rawTop = fitsBelow
        ? rect.bottom + 8
        : rect.top - popoverHeight - 8;
      const top = Math.max(
        boundsTop,
        Math.min(rawTop, Math.max(boundsTop, boundsBottom - popoverHeight)),
      );

      const maxLeft = Math.max(boundsLeft, boundsRight - popoverWidth);
      const left = Math.max(boundsLeft, Math.min(rect.left, maxLeft));

      setCoords((prev) => {
        if (
          prev &&
          prev.top === top &&
          prev.left === left &&
          prev.maxWidth === maxWidth
        ) {
          return prev;
        }
        return { top, left, maxWidth };
      });
    } catch {
      setCoords(null);
    }
  }, [editor, suggestion, scrollRef]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, coords !== null]);

  useEffect(() => {
    if (!suggestion) return;

    const scrollEl = scrollRef?.current;
    scrollEl?.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", updatePosition);

    return () => {
      scrollEl?.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
    };
  }, [suggestion, scrollRef, updatePosition]);

  if (!suggestion || !coords) return null;

  const cat =
    CATEGORY_MAP.get(suggestion.category) ?? REVIEW_CATEGORIES[0];

  return (
    <div
      ref={popoverRef}
      data-testid="grammar-fix-popover"
      role="dialog"
      aria-label="Grammar suggestion"
      style={{ top: coords.top, left: coords.left, maxWidth: coords.maxWidth }}
      onMouseDown={(e) => e.preventDefault()}
      className="fixed z-40 w-[340px] glass-pop rounded-2xl p-3 space-y-2.5 text-xs shadow-lg"
    >
      {/* Row 1: Category badge + index + dismiss */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${cat.badgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${cat.dotClass}`} />
          {cat.label}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {totalCount > 1 && (
            <span className="text-[10.5px] font-mono text-text-muted tabular-nums">
              {activeIndex + 1}/{totalCount}
            </span>
          )}
          <button
            type="button"
            data-testid="grammar-fix-dismiss-btn"
            aria-label="Ignore suggestion"
            onClick={onDismiss}
            title="Ignore (Esc)"
            className="p-1 rounded-full text-text-muted hover:text-text-primary hover:bg-hover-bg active:scale-[0.97] transition-colors cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Row 2: Full diff and explanation (wraps naturally, never truncated) */}
      <div className="space-y-1">
        <div className="text-[13px] leading-snug break-words">
          <span className="line-through text-text-muted">
            {suggestion.original}
          </span>
          <span className="text-text-muted mx-1.5">→</span>
          <span className="font-semibold text-accent">
            {suggestion.replacement}
          </span>
        </div>

        {suggestion.reason && (
          <p className="text-[11.5px] text-text-secondary leading-relaxed break-words">
            {suggestion.reason}
          </p>
        )}
      </div>

      {/* Row 3: Actions */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="grammar-fix-apply-btn"
            onClick={onApply}
            title="Apply fix (⌥Enter)"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent text-white text-[11px] font-medium hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Check size={11} />
            <span>Fix</span>
            <kbd className="text-[10px] opacity-85 font-mono">⌥↵</kbd>
          </button>

          {totalCount > 1 && onApplyAll && (
            <button
              type="button"
              data-testid="grammar-fix-all-popover-btn"
              onClick={onApplyAll}
              title="Apply all fixes (⌘Z to undo)"
              className="px-2.5 py-1 rounded-lg bg-hover-bg text-text-primary hover:bg-active-bg text-[11px] font-medium active:scale-[0.97] transition-all cursor-pointer"
            >
              Fix All
            </button>
          )}
        </div>

        <span className="text-[10px] font-mono text-text-muted">
          Esc ignore
        </span>
      </div>
    </div>
  );
});
