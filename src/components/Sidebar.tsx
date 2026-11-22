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
  currentFilePath?: string | null;
}

function formatDate(timestamp: number): string {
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
}

export const Sidebar = memo(function Sidebar({
  editor,
  recentFiles,
  onOpenRecent,
  onRemoveRecent,
  onClearRecent,
  maxVisibleRecent = 5,
  currentFilePath = null,
}: SidebarProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);

  // Show the most recent files first, collapsing the rest behind a toggle.
  const MAX_VISIBLE_RECENT = Math.max(1, maxVisibleRecent);
  const recentCount = recentFiles.length;
  const hiddenRecentCount = Math.max(0, recentCount - MAX_VISIBLE_RECENT);
  const visibleRecent = recentFiles.slice(0, MAX_VISIBLE_RECENT);

  const renderFileItem = (file: RecentFile) => {
    const isActive = Boolean(currentFilePath && file.path === currentFilePath);
    return (
      <div
        key={file.path}
        className={`group relative flex items-center gap-2.5 mx-2 px-2.5 py-2 rounded-[10px] cursor-pointer transition-colors active:scale-[0.99] ${
          isActive
            ? "bg-accent-soft text-accent"
            : "hover:bg-hover-bg active:bg-active-bg"
        }`}
        onClick={() => onOpenRecent(file.path)}
        title={file.path}
      >
        <div
          className={`shrink-0 w-7 h-7 rounded-[8px] flex items-center justify-center ${
            isActive
              ? "bg-accent/15 text-accent"
              : "bg-surface-subtle text-text-muted"
          }`}
        >
          <FileText size={13} />
        </div>
        <div className="flex-1 min-w-0">
          <div
            className={`text-[13px] font-semibold leading-tight truncate ${
              isActive ? "text-accent" : "text-text-primary"
            }`}
          >
            {stripExtension(file.name)}
          </div>
          <div
            className={`text-[11px] mt-0.5 ${
              isActive ? "text-accent/75" : "text-text-muted"
            }`}
          >
            {formatDate(file.openedAt)}
          </div>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemoveRecent(file.path);
          }}
          className="opacity-0 group-hover:opacity-100 absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-hover-bg transition-opacity"
          title="Remove"
        >
          <X size={12} className="text-text-muted" />
        </button>
      </div>
    );
  };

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
    const container = view?.dom?.closest?.(".overflow-y-auto") as HTMLElement | null;
    const coords = view?.coordsAtPos?.(pos);

    if (container && coords) {
      const containerTop = container.getBoundingClientRect().top;
      const targetTop = Math.max(0, container.scrollTop + coords.top - containerTop - 24);
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top: targetTop, behavior: "smooth" });
      } else {
        container.scrollTop = targetTop;
      }
      return;
    }

    const domAtPos = view?.domAtPos?.(pos)?.node;
    const targetEl =
      domAtPos instanceof HTMLElement
        ? domAtPos
        : domAtPos?.parentElement ?? null;
    targetEl?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Recent Files — Floating Liquid Glass list */}
      {recentFiles.length > 0 && (
        <div className="pt-3 pb-1.5 shrink-0 max-h-[50%] overflow-y-auto">
          <div className="group flex items-center justify-between px-4 pb-1.5">
            <span className="text-[11px] font-medium text-text-muted/70 tracking-normal select-none">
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
              className={`opacity-0 group-hover:opacity-100 text-[10px] transition-opacity px-1.5 py-0.5 rounded-[5px] ${
                confirmClear
                  ? "text-red-500 bg-red-500/10 hover:bg-red-500/20"
                  : "text-text-muted hover:text-red-500 hover:bg-hover-bg"
              }`}
              title={confirmClear ? "Click again to confirm" : "Clear all recent files"}
            >
              {confirmClear ? "Clear?" : "Clear all"}
            </button>
          </div>
          <div className="space-y-0.5">
            {visibleRecent.map(renderFileItem)}

            {/* Older files, revealed when expanded */}
            {showAllRecent && hiddenRecentCount > 0 && (
              <div className="animate-fade-in space-y-0.5">
                {recentFiles.slice(MAX_VISIBLE_RECENT).map(renderFileItem)}
              </div>
            )}

            {/* Toggle: show all / show less */}
            {hiddenRecentCount > 0 && (
              <button
                onClick={() => setShowAllRecent((v) => !v)}
                className="block w-[calc(100%-1rem)] mx-2 text-left px-2.5 py-1.5 text-[11px] font-medium text-text-muted hover:text-accent hover:bg-hover-bg transition-colors rounded-[8px]"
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
      <div className="mx-3.5 h-px bg-border/70 shrink-0" />

      {/* Outline */}
      <div className="px-4 pt-3 pb-1.5 text-[11px] font-medium text-text-muted/70 tracking-normal select-none shrink-0">
        Outline
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3">
        {headings.length === 0 ? (
          <div className="px-2 pt-4 text-[13px] text-text-muted/50 text-center leading-relaxed">
            No headings yet
          </div>
        ) : (
          <nav className="space-y-0.5">
            {headings.map((h, i) => (
              <button
                key={`${h.pos}-${i}`}
                onClick={() => scrollToHeading(h.pos)}
                className={`w-full text-left px-2.5 py-1.5 rounded-[8px] hover:text-text-primary hover:bg-hover-bg active:bg-active-bg transition-colors active:scale-[0.99] flex items-center ${
                  h.level === 1
                    ? "text-[13px] font-semibold text-text-primary"
                    : h.level === 2
                      ? "text-[13px] font-medium text-text-secondary"
                      : "text-text-muted text-[12.5px]"
                }`}
                style={{ paddingLeft: `${10 + (h.level - 1) * 12}px` }}
              >
                {h.level > 1 && (
                  <span
                    aria-hidden="true"
                    className="w-px h-3.5 bg-border mr-2 shrink-0"
                  />
                )}
                <span className="truncate">{h.text}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
});
