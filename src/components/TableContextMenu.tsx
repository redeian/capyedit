import { useState, useEffect, useCallback, useRef } from "react";
import type { Editor } from "@tiptap/react";
import {
  Trash2,
  Columns,
  Rows,
  Plus,
  Minus,
} from "lucide-react";

interface TableContextMenuProps {
  editor: Editor;
}

export function TableContextMenu({ editor }: TableContextMenuProps) {
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      // Check if the click target is inside a table
      let target = e.target as HTMLElement | null;
      let inTable = false;
      while (target) {
        if (target.tagName === "TABLE") {
          inTable = true;
          break;
        }
        target = target.parentElement;
      }

      if (inTable) {
        e.preventDefault();
        setPosition({ x: e.clientX, y: e.clientY });
        setShow(true);
      } else {
        setShow(false);
      }
    };

    const handleClick = () => {
      setShow(false);
    };

    const editorDom = editor.view.dom;
    editorDom.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("click", handleClick);

    return () => {
      editorDom.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("click", handleClick);
    };
  }, [editor]);

  // Execute a command and hide the menu
  const exec = useCallback((fn: () => boolean) => {
    fn();
    setShow(false);
    editor.commands.focus();
  }, [editor]);

  if (!show) return null;

  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-48 py-1 rounded-lg bg-surface border border-border shadow-xl text-sm"
      style={{ top: position.y, left: position.x }}
      contentEditable={false}
    >
      <div className="px-3 py-1.5 text-xs font-medium text-text-muted uppercase tracking-wider">Row</div>
      <button
        onClick={() => exec(() => editor.chain().focus().addRowBefore().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-black/5 transition-colors text-left"
      >
        <Plus size={14} /><Rows size={14} /> Insert above
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().addRowAfter().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-black/5 transition-colors text-left"
      >
        <Rows size={14} /><Plus size={14} /> Insert below
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().deleteRow().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-black/5 transition-colors text-left"
      >
        <Minus size={14} /><Rows size={14} /> Delete row
      </button>

      <div className="h-px bg-border my-1" />

      <div className="px-3 py-1.5 text-xs font-medium text-text-muted uppercase tracking-wider">Column</div>
      <button
        onClick={() => exec(() => editor.chain().focus().addColumnBefore().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-black/5 transition-colors text-left"
      >
        <Plus size={14} /><Columns size={14} /> Insert before
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().addColumnAfter().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-black/5 transition-colors text-left"
      >
        <Columns size={14} /><Plus size={14} /> Insert after
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().deleteColumn().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-black/5 transition-colors text-left"
      >
        <Minus size={14} /><Columns size={14} /> Delete column
      </button>

      <div className="h-px bg-border my-1" />

      <button
        onClick={() => exec(() => editor.chain().focus().deleteTable().run())}
        className="w-full flex items-center gap-3 px-3 py-1.5 hover:bg-red-100 text-red-500 transition-colors text-left"
      >
        <Trash2 size={14} /> Delete table
      </button>
    </div>
  );
}
