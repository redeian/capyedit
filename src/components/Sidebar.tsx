import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";

interface HeadingItem {
  level: number;
  text: string;
  pos: number;
}

interface SidebarProps {
  editor: Editor | null;
}

export function Sidebar({ editor }: SidebarProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([]);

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
    return () => { editor.off("update", updateHeadings); };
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

  if (headings.length === 0) {
    return (
      <div className="p-4 text-sm text-text-muted text-center">
        No headings found
      </div>
    );
  }

  return (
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
  );
}
