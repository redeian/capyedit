import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Clock, X, Trash2, FileText } from "lucide-react";
import type { RecentFile } from "../hooks/useRecentFiles";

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
}

export function Sidebar({
  editor,
  recentFiles,
  onOpenRecent,
  onRemoveRecent,
  onClearRecent,
}: SidebarProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [showRecent, setShowRecent] = useState(true);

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
    editor.on("update", updateHeadings);
    return () => {
      editor.off("update", updateHeadings);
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
    return date.toLocaleDateString();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Recent Files */}
      {recentFiles.length > 0 && (
        <div className="border-b border-border">
          <button
            onClick={() => setShowRecent(!showRecent)}
            className="flex items-center gap-1.5 w-full px-3 py-2 text-xs font-medium text-text-muted uppercase tracking-wider hover:text-text-primary transition-colors"
          >
            <Clock size={12} />
            <span className="flex-1 text-left">Recent</span>
            <span className="text-[10px] text-text-muted">{recentFiles.length}</span>
            <svg
              className={`w-3 h-3 transition-transform ${showRecent ? "rotate-90" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>

          {showRecent && (
            <div className="pb-2">
              {recentFiles.map((file) => (
                <div
                  key={file.path}
                  className="group flex items-center gap-1.5 px-2 py-1 mx-1.5 rounded hover:bg-black/5 transition-colors cursor-pointer"
                  onClick={() => onOpenRecent(file.path)}
                  title={file.path}
                >
                  <FileText size={12} className="text-text-muted shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-text-primary truncate">
                      {file.name}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {formatDate(file.openedAt)}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveRecent(file.path);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-black/10 transition-all shrink-0"
                    title="Remove from recent"
                  >
                    <X size={10} className="text-text-muted" />
                  </button>
                </div>
              ))}
              <button
                onClick={onClearRecent}
                className="flex items-center gap-1 w-full px-3 py-1 text-[10px] text-text-muted hover:text-red-500 transition-colors"
              >
                <Trash2 size={10} />
                <span>Clear all</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Outline */}
      <div className="p-3 text-xs font-medium text-text-muted uppercase tracking-wider border-b border-border">
        Outline
      </div>

      <div className="flex-1 overflow-y-auto">
        {headings.length === 0 ? (
          <div className="p-4 text-sm text-text-muted text-center">
            No headings found
          </div>
        ) : (
          <nav className="p-2 space-y-0.5">
            {headings.map((h, i) => (
              <button
                key={`${h.pos}-${i}`}
                onClick={() => scrollToHeading(h.pos)}
                className="w-full text-left px-2 py-1 rounded text-sm hover:bg-black/5 transition-colors truncate"
                style={{ paddingLeft: `${8 + (h.level - 1) * 16}px` }}
              >
                <span className="text-xs text-text-muted mr-1.5 font-mono">
                  H{h.level}
                </span>
                {h.text}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
