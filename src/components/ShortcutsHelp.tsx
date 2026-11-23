import { X } from "lucide-react";
import { memo, useEffect } from "react";
import { AnimatedPresence } from "./AnimatedPresence";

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
      { keys: "⌘⇧E", label: "Inline code" },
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
      { keys: "⌘⇧9", label: "Task list" },
      { keys: "⌘]", label: "Indent list item" },
      { keys: "⌘[", label: "Outdent list item" },
      { keys: "Tab", label: "Indent (list item / text)" },
      { keys: "⇧Tab", label: "Outdent (list item / text)" },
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
      { keys: "⌘E / ⌘\\", label: "Toggle sidebar" },
      { keys: "⌘F", label: "Find & Replace" },
      { keys: "⌘⇧F", label: "Universal Search" },
      { keys: "⌘⇧M", label: "Toggle raw mode" },
      { keys: "⌘J / ⌘⇧/", label: "Toggle AI Assistant" },
      { keys: "⌘⇧H", label: "Open Hermes Agent in Sidebar" },
      { keys: "⌘ +", label: "Zoom In" },
      { keys: "⌘ -", label: "Zoom Out" },
      { keys: "⌘ 0", label: "Reset Zoom to 100%" },
      { keys: "⌘/", label: "Command menu" },
      { keys: "⌘?", label: "Show this help" },
    ],
  },
  {
    title: "Inline Writing Assist",
    shortcuts: [
      { keys: "Tab", label: "Accept suggestion" },
      { keys: "⌥→", label: "Accept next word" },
      { keys: "⌥Space", label: "Trigger / regenerate" },
      { keys: "⌘⇧G", label: "Grammar & style panel" },
      { keys: "⌥↵", label: "Apply grammar fix" },
      { keys: "Esc", label: "Dismiss suggestion" },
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

  return (
    <AnimatedPresence open={open} origin="center">
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center"
        onClick={onClose}
      >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative glass-pop rounded-[20px] w-[560px] max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="glass-pop-header sticky top-0 z-10">
          <h2 className="glass-pop-title">Keyboard Shortcuts</h2>
          <button
            onClick={onClose}
            className="glass-pop-close"
            title="Close (Esc)"
          >
            <X size={16} />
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
                    <kbd className="bg-surface-subtle border border-border rounded-md px-1.5 py-0.5 text-[11px] font-mono text-text-secondary">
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
          Press <kbd className="bg-surface-subtle border border-border rounded-md px-1.5 py-0.5 text-[11px] font-mono text-text-secondary">Esc</kbd> or click outside to close
        </div>
      </div>
    </div>
    </AnimatedPresence>
  );
});