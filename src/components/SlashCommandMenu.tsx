import { useState, useEffect, useRef, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import { AnimatedPresence } from "./AnimatedPresence";
import {
  Braces,
  Workflow,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Minus,
  Table2,
  Type,
  Sparkles,
  Bot,
  Bold,
  Italic,
  Strikethrough,
  Code,
} from "lucide-react";

interface SlashMenuProps {
  editor: Editor;
  position: { top: number; left: number } | null;
  onClose: () => void;
  deleteTriggerRef?: React.RefObject<boolean>;
  onOpenAI?: () => void;
  onOpenHermes?: () => void;
}

interface SlashActionContext {
  onOpenAI?: () => void;
  onOpenHermes?: () => void;
}

interface SlashItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  description: string;
  action: (editor: Editor, ctx: SlashActionContext) => void;
}

const ITEMS: SlashItem[] = [
  {
    id: "paragraph",
    label: "Paragraph",
    icon: <Type size={16} />,
    description: "Plain text block",
    action: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    id: "heading1",
    label: "Heading 1",
    icon: <Heading1 size={16} />,
    description: "Big section heading",
    action: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: "heading2",
    label: "Heading 2",
    icon: <Heading2 size={16} />,
    description: "Medium section heading",
    action: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: "heading3",
    label: "Heading 3",
    icon: <Heading3 size={16} />,
    description: "Small section heading",
    action: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: "bold",
    label: "Bold",
    icon: <Bold size={16} />,
    description: "Make text bold",
    action: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    id: "italic",
    label: "Italic",
    icon: <Italic size={16} />,
    description: "Italicize text",
    action: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    id: "strike",
    label: "Strikethrough",
    icon: <Strikethrough size={16} />,
    description: "Cross out text",
    action: (editor) => editor.chain().focus().toggleStrike().run(),
  },
  {
    id: "inlineCode",
    label: "Inline Code",
    icon: <Code size={16} />,
    description: "Inline code formatting",
    action: (editor) => editor.chain().focus().toggleCode().run(),
  },
  {
    id: "bulletList",
    label: "Bullet List",
    icon: <List size={16} />,
    description: "Unordered list",
    action: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: "orderedList",
    label: "Numbered List",
    icon: <ListOrdered size={16} />,
    description: "Ordered list",
    action: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: "taskList",
    label: "Task List",
    icon: <CheckSquare size={16} />,
    description: "Checklist with checkboxes",
    action: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: "table",
    label: "Table",
    icon: <Table2 size={16} />,
    description: "Insert a 3x3 table",
    action: (editor) =>
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    id: "codeBlock",
    label: "Code Block",
    icon: <Braces size={16} />,
    description: "Code snippet with syntax highlighting",
    action: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: "mermaid",
    label: "Mermaid Diagram",
    icon: <Workflow size={16} />,
    description: "Flowchart, sequence diagram, and more",
    action: (editor) => {
      const { tr } = editor.state;
      const node = editor.schema.nodes.mermaidBlock.create({
        language: "mermaid",
        source:
          "graph TD\n    A[Start] --> B{Is it working?}\n    B -->|Yes| C[Great!]\n    B -->|No| D[Fix it]\n    D --> A",
      });
      tr.replaceSelectionWith(node);
      editor.view.dispatch(tr);
      editor.view.focus();
    },
  },
  {
    id: "blockquote",
    label: "Quote",
    icon: <Quote size={16} />,
    description: "Blockquote / callout",
    action: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    id: "divider",
    label: "Divider",
    icon: <Minus size={16} />,
    description: "Horizontal rule",
    action: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
  {
    id: "ai",
    label: "AI",
    icon: <Sparkles size={16} />,
    description: "Open AI assistant",
    action: (_editor, ctx) => ctx.onOpenAI?.(),
  },
  {
    id: "hermes",
    label: "Hermes",
    icon: <Bot size={16} />,
    description: "Open Hermes agent",
    action: (_editor, ctx) => ctx.onOpenHermes?.(),
  },
];

export function SlashCommandMenu({
  editor,
  position,
  onClose,
  deleteTriggerRef,
  onOpenAI,
  onOpenHermes,
}: SlashMenuProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const filtered = query
    ? ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(query.toLowerCase()) ||
          item.description.toLowerCase().includes(query.toLowerCase()),
      ).sort((a, b) => {
        const q = query.toLowerCase();
        const aLabelExact = a.label.toLowerCase() === q;
        const bLabelExact = b.label.toLowerCase() === q;
        if (aLabelExact && !bLabelExact) return -1;
        if (!aLabelExact && bLabelExact) return 1;
        const aLabelStart = a.label.toLowerCase().startsWith(q);
        const bLabelStart = b.label.toLowerCase().startsWith(q);
        if (aLabelStart && !bLabelStart) return -1;
        if (!aLabelStart && bLabelStart) return 1;
        const aLabelMatch = a.label.toLowerCase().includes(q);
        const bLabelMatch = b.label.toLowerCase().includes(q);
        if (aLabelMatch && !bLabelMatch) return -1;
        if (!aLabelMatch && bLabelMatch) return 1;
        return a.label.localeCompare(b.label);
      })
    : ITEMS;

  // Reset selection when filter changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Focus the search input
  useEffect(() => {
    if (position) {
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [position]);

  // Re-position if menu overflows viewport after render
  useEffect(() => {
    if (!position || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const margin = 6;
    let { top, left } = position;

    // Clamp right edge
    if (left + rect.width + margin > window.innerWidth) {
      left = window.innerWidth - rect.width - margin;
    }
    // Clamp left edge
    if (left < margin) {
      left = margin;
    }
    // Clamp bottom edge
    if (top + rect.height + margin > window.innerHeight) {
      top = window.innerHeight - rect.height - margin;
    }
    // Clamp top edge
    if (top < margin) {
      top = margin;
    }

    // Only update if position actually changed
    if (top !== position.top || left !== position.left) {
      menuRef.current.style.top = top + "px";
      menuRef.current.style.left = left + "px";
    }
  }, [position]);

  const execute = useCallback(
    (item: SlashItem) => {
      const { from } = editor.state.selection;
      if (deleteTriggerRef?.current) {
        // Remove the "/" that triggered the menu.
        const textFrom = from - query.length - 1; // -1 for the "/"
        if (textFrom >= 0) {
          editor
            .chain()
            .focus()
            .deleteRange({ from: textFrom, to: from })
            .run();
        }
      } else {
        editor.commands.focus();
      }
      item.action(editor, { onOpenAI, onOpenHermes });
      onClose();
    },
    [editor, query, onClose, deleteTriggerRef, onOpenAI, onOpenHermes],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % filtered.length);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
      return;
    }

    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        execute(filtered[selectedIndex]);
      }
      return;
    }

    // Let Backspace close if query is empty
    if (e.key === "Backspace" && query === "") {
      onClose();
      return;
    }
  };

  return (
    <AnimatedPresence open={!!position} origin="top left">
      <div
        ref={menuRef}
        className="fixed z-[100] w-[280px] glass-pop rounded-2xl overflow-hidden"
        style={{ top: position!.top, left: position!.left }}
        onMouseDown={(e) => e.preventDefault()}
      >
      {/* Search input */}
      <div className="px-2 pt-2 pb-1">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Filter…"
          className="glass-pop-input"
        />
      </div>

      {/* Items list */}
      <div className="max-h-[280px] overflow-y-auto px-1.5 pb-1.5">
        {filtered.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-text-muted">
            No results
          </div>
        ) : (
          filtered.map((item, index) => (
            <button
              key={item.id}
              onClick={(e) => {
                e.preventDefault();
                execute(item);
              }}
              onMouseEnter={() => setSelectedIndex(index)}
              className={`glass-pop-item transition-colors ${
                index === selectedIndex
                  ? "!bg-accent-soft !text-accent"
                  : "text-text-primary hover:bg-hover-bg"
              }`}
            >
              <span
                className={`flex items-center justify-center w-7 h-7 rounded-lg shrink-0 ${
                  index === selectedIndex
                    ? "bg-accent-soft text-accent"
                    : "bg-hover-bg text-text-muted"
                }`}
              >
                {item.icon}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-medium leading-tight">{item.label}</div>
                <div className="text-[10px] text-text-muted truncate leading-tight mt-0.5">
                  {item.description}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
    </AnimatedPresence>
  );
}
