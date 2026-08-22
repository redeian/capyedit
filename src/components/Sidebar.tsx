import { memo, useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { X, FileText } from "lucide-react";
import type { RecentFile } from "../hooks/useRecentFiles";
import { stripExtension } from "../lib/fileFormat";

interface HeadingItem {
  level: number;
  text: string;
  pos: number;
}

interface SidebarProps {
  editor: Editor | null;
  recentFiles: RecentFile[];
  onOpenRecent: (path: string) => void;
  onRemoveRecent: (path: string) => void;
  onClearRecent: () => void;
  /** How many recent files to show before collapsing the rest. */
  maxVisibleRecent?: number;
}

export const Sidebar = memo(function Sidebar({
  editor,
  recentFiles,
  onOpenRecent,
  onRemoveRecent,
  onClearRecent,
  maxVisibleRecent = 5,
}: SidebarProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);

  // Show the most recent files first, collapsing the rest behind a toggle.
  const MAX_VISIBLE_RECENT = Math.max(1, maxVisibleRecent);
  const recentCount = recentFiles.length;
  const hiddenRecentCount = Math.max(0, recentCount - MAX_VISIBLE_RECENT);
  const visibleRecent = recentFiles.slice(0, MAX_VISIBLE_RECENT);

  const renderFileItem = (file: RecentFile) => (
    <div
      key={file.path}
      className="group relative flex items-center gap-2.5 px-4 py-2 rounded-none cursor-pointer transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] active:scale-[0.99]"
      onClick={() => onOpenRecent(file.path)}
      title={file.path}
    >
      <div className="shrink-0 w-7 h-7 rounded-[7px] bg-black/[0.04] flex items-center justify-center">
        <FileText size={13} className="text-text-muted/70" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-text-primary leading-tight truncate">
          {stripExtension(file.name)}
        </div>
        <div className="text-[11px] text-text-muted/50 mt-0.5">
          {formatDate(file.openedAt)}
        </div>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemoveRecent(file.path);
        }}
        className="opacity-0 group-hover:opacity-100 absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-black/[0.06] transition-opacity"
        title="Remove"
      >
        <X size={12} className="text-text-muted/40" />
      </button>
    </div>
  );

  useEffect(() => {
    if (!editor || editor.isDestroyed) {
      setHeadings([]);
      return;
    }

    const updateHeadings = () => {
      const items: HeadingItem[] = [];
      editor.state.doc.descendants((node: any, pos: number) => {
        if (node.type.name === "heading") {
          const text = node.textContent;
          if (text) {
            items.push({ level: node.attrs.level, text, pos });
          }
        }
      });
      setHeadings(items);
    };

    updateHeadings();
    const handleTransaction = ({ transaction }: { transaction: any }) => {
      if (transaction.docChanged) {
        updateHeadings();
      }
    };
    editor.on("transaction", handleTransaction);
    return () => {
      editor.off("transaction", handleTransaction);
    };
  }, [editor]);

  const scrollToHeading = (pos: number) => {
    if (!editor || editor.isDestroyed) return;
    editor.commands.focus();
    editor.commands.setTextSelection({ from: pos, to: pos });
    const { view } = editor;
    const coords = view.coordsAtPos(pos);
    if (coords) {
      window.scrollTo({ top: coords.top - 100, behavior: "smooth" });
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Recent Files — Apple Notes style */}
      {recentFiles.length > 0 && (
        <div className="pt-3 pb-1.5">
          <div className="group flex items-center justify-between px-4 pb-1.5">
            <span className="text-[11px] font-medium text-text-muted/60 tracking-normal select-none">
              Recent
            </span>
            <button
              onClick={() => {
                if (confirmClear) {
                  onClearRecent();
                  setConfirmClear(false);
                } else {
                  setConfirmClear(true);
                }
              }}
              onBlur={() => setConfirmClear(false)}
              className={`opacity-0 group-hover:opacity-100 text-[10px] transition-opacity px-1.5 py-0.5 rounded-[4px] ${
                confirmClear
                  ? "text-red-500 bg-red-500/10 hover:bg-red-500/20"
                  : "text-text-muted/30 hover:text-red-500 hover:bg-black/[0.04]"
              }`}
              title={confirmClear ? "Click again to confirm" : "Clear all recent files"}
            >
              {confirmClear ? "Clear?" : "Clear all"}
            </button>
          </div>
          <div className="space-y-[1px]">
            {visibleRecent.map(renderFileItem)}

            {/* Older files, revealed when expanded */}
            {showAllRecent && hiddenRecentCount > 0 && (
              <div className="animate-fade-in">
                {recentFiles.slice(MAX_VISIBLE_RECENT).map(renderFileItem)}
              </div>
            )}

            {/* Toggle: show all / show less */}
            {hiddenRecentCount > 0 && (
              <button
                onClick={() => setShowAllRecent((v) => !v)}
                className="w-full text-left px-4 py-1.5 text-[11px] font-medium text-text-muted/60 hover:text-accent hover:bg-black/[0.03] transition-colors rounded-none"
              >
                {showAllRecent
                  ? "Show less"
                  : `Show all (${hiddenRecentCount} more)`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Divider */}
      <div className="mx-4 h-px bg-border/60" />

      {/* Outline */}
      <div className="px-4 pt-3 pb-1.5 text-[11px] font-medium text-text-muted/60 tracking-normal select-none">
        Outline
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3">
        {headings.length === 0 ? (
          <div className="px-1 pt-4 text-[13px] text-text-muted/40 text-center leading-relaxed">
            No headings yet
          </div>
        ) : (
          <nav className="space-y-[1px]">
            {headings.map((h, i) => (
              <button
                key={`${h.pos}-${i}`}
                onClick={() => scrollToHeading(h.pos)}
                className="w-full text-left px-3 py-1.5 rounded-[6px] text-[13px] text-text-muted/80 hover:text-text-primary hover:bg-black/[0.03] active:bg-black/[0.06] transition-colors truncate active:scale-[0.99]"
                style={{ paddingLeft: `${12 + (h.level - 1) * 14}px` }}
              >
                {h.text}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
});
