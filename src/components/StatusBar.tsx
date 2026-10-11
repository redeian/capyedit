import { useMemo, memo } from "react";
import { Minus, Plus } from "lucide-react";

interface StatusBarProps {
  content: string;
  isMarkdown?: boolean;
  zoom: number;
  onZoomChange: (val: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
}

export const StatusBar = memo(function StatusBar({
  content,
  isMarkdown = true,
  zoom,
  onZoomChange,
  onZoomIn,
  onZoomOut,
  onResetZoom,
}: StatusBarProps) {
  const stats = useMemo(() => {
    const text = content || "";
    const charCount = text.length;

    if (isMarkdown) {
      // Word count: split by whitespace, filter non-empty tokens
      const words = text.trim().split(/\s+/).filter(Boolean).length;
      return `${words.toLocaleString()} ${words === 1 ? "word" : "words"}  ·  ${charCount.toLocaleString()} ${charCount === 1 ? "character" : "characters"}`;
    } else {
      const lineCount = text.length === 0 ? 0 : (text.match(/\n/g) || []).length + 1;
      return `${lineCount.toLocaleString()} ${lineCount === 1 ? "line" : "lines"}  ·  ${charCount.toLocaleString()} ${charCount === 1 ? "character" : "characters"}`;
    }
  }, [content, isMarkdown]);

  return (
    <footer
      data-testid="status-bar"
      className="h-6 border-t border-border bg-bg-sidebar/95 text-[11px] text-text-muted flex items-center justify-between px-3 select-none shrink-0 z-20"
    >
      {/* Document Stats (Left) */}
      <div data-testid="status-bar-stats" className="font-mono tracking-tight text-text-muted truncate">
        {stats}
      </div>

      {/* Word-style Zoom Controls (Right) */}
      <div className="flex items-center gap-1.5 shrink-0 ml-4">
        <button
          type="button"
          data-testid="zoom-out-btn"
          aria-label="Zoom out"
          onClick={onZoomOut}
          disabled={zoom <= 50}
          className="p-0.5 rounded text-text-muted hover:text-text-primary hover:bg-black/5 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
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
          className="w-20 md:w-28 h-1 bg-border rounded-lg appearance-none cursor-pointer accent-accent"
          title={`Zoom: ${zoom}%`}
        />

        <button
          type="button"
          data-testid="zoom-in-btn"
          aria-label="Zoom in"
          onClick={onZoomIn}
          disabled={zoom >= 200}
          className="p-0.5 rounded text-text-muted hover:text-text-primary hover:bg-black/5 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Zoom in (⌘+)"
        >
          <Plus size={11} strokeWidth={2.5} />
        </button>

        <button
          type="button"
          data-testid="zoom-reset-btn"
          onClick={onResetZoom}
          className="w-10 text-right font-mono hover:text-text-primary hover:underline cursor-pointer ml-0.5"
          title="Reset zoom to 100% (⌘0)"
        >
          {zoom}%
        </button>
      </div>
    </footer>
  );
});
