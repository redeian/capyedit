import { X } from "lucide-react";
import { memo, useEffect } from "react";

interface ShortcutsHelpProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: { title: string; shortcuts: { keys: string; label: string }[] }[] = [
  {
    title: "Formatting",
    shortcuts: [
      { keys: "⌘B", label: "Bold" },
      { keys: "⌘I", label: "Italic" },
      { keys: "⌘⇧X", label: "Strikethrough" },
      { keys: "⌘E", label: "Inline code" },
      { keys: "⌘⇧K", label: "Code block" },
      { keys: "⌘⇧Q", label: "Blockquote" },
    ],
  },
  {
    title: "Headings & Lists",
    shortcuts: [
      { keys: "⌘0", label: "Paragraph" },
      { keys: "⌘1", label: "Heading 1" },
      { keys: "⌘2", label: "Heading 2" },
      { keys: "⌘3", label: "Heading 3" },
      { keys: "⌘4", label: "Heading 4" },
      { keys: "⌘.", label: "Bullet list" },
      { keys: "⌘⇧7", label: "Numbered list" },
    ],
  },
  {
    title: "File",
    shortcuts: [
      { keys: "⌘N", label: "New file" },
      { keys: "⌘O", label: "Open file" },
      { keys: "⌘S", label: "Save" },
      { keys: "⌘⇧S", label: "Save as" },
      { keys: "⌘W", label: "Close window" },
      { keys: "⌘Q", label: "Quit (close all windows)" },
    ],
  },
  {
    title: "View & Tools",
    shortcuts: [
      { keys: "⌘\\", label: "Toggle sidebar" },
      { keys: "⌘F", label: "Find & Replace" },
      { keys: "⌘⇧M", label: "Toggle raw mode" },
      { keys: "⌘J", label: "AI settings" },
      { keys: "⌘/", label: "AI edit / generate" },
      { keys: "⌘?", label: "Show this help" },
    ],
  },
];

export const ShortcutsHelp = memo(function ShortcutsHelp({ open, onClose }: ShortcutsHelpProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative bg-surface border border-border rounded-2xl shadow-2xl w-[560px] max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border sticky top-0 bg-surface z-10">
          <h2 className="text-sm font-semibold text-text-primary">Keyboard Shortcuts</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-black/5 transition-colors active:scale-[0.97]"
            title="Close (Esc)"
          >
            <X size={16} className="text-text-muted" />
          </button>
        </div>

        {/* Shortcut groups */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 p-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-2">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.shortcuts.map((sc) => (
                  <div key={sc.keys} className="flex items-center justify-between">
                    <span className="text-xs text-text-primary">{sc.label}</span>
                    <kbd className="text-[11px] font-medium text-text-muted bg-black/5 border border-border rounded px-1.5 py-0.5 font-mono">
                      {sc.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="px-5 py-3 border-t border-border text-[11px] text-text-muted">
          Press <kbd className="font-mono bg-black/5 border border-border rounded px-1 py-0.5">Esc</kbd> or click outside to close
        </div>
      </div>
    </div>
  );
});