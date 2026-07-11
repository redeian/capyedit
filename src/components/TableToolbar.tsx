import { useState, useEffect, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import {
  Trash2,
  Columns,
  Rows,
  Plus,
  Minus,
} from "lucide-react";

interface TableToolbarProps {
  editor: Editor;
}

export function TableToolbar({ editor }: TableToolbarProps) {
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const update = useCallback(() => {
    const { selection } = editor.state;
    const { $from } = selection;

    // Walk up the node path to find if we're inside a table
    let isTable = false;
    for (let d = $from.depth; d >= 0; d--) {
      const node = $from.node(d);
      if (node.type.name === "table") {
        isTable = true;
        break;
      }
    }

    if (isTable) {
      // Find the table DOM element
      const editorDom = editor.view.dom;
      const tableEl = editorDom.querySelector("table");
      if (tableEl) {
        const editorRect = editorDom.getBoundingClientRect();
        const tableRect = tableEl.getBoundingClientRect();
        setPosition({
          top: tableRect.top - editorRect.top - 44,
          left: tableRect.left - editorRect.left + tableRect.width / 2,
        });
      }
      setShow(true);
    } else {
      setShow(false);
    }
  }, [editor]);

  useEffect(() => {
    editor.on("selectionUpdate", update);
    editor.on("update", update);
    // Initial check
    setTimeout(update, 50);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("update", update);
    };
  }, [editor, update]);

  if (!show) return null;

  return (
    <div
      className="absolute z-50 flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-surface border border-border shadow-lg -translate-x-1/2 pointer-events-auto"
      style={{ top: position.top, left: position.left }}
      contentEditable={false}
    >
      <button
        onClick={() => editor.chain().focus().addRowBefore().run()}
        className="p-1 rounded hover:bg-black/5 transition-colors"
        title="Insert row above"
      >
        <Plus size={14} />
        <Rows size={12} className="-ml-0.5" />
      </button>
      <button
        onClick={() => editor.chain().focus().addRowAfter().run()}
        className="p-1 rounded hover:bg-black/5 transition-colors"
        title="Insert row below"
      >
        <Rows size={12} />
        <Plus size={14} className="-ml-0.5" />
      </button>
      <div className="w-px h-4 bg-border mx-0.5" />
      <button
        onClick={() => editor.chain().focus().addColumnBefore().run()}
        className="p-1 rounded hover:bg-black/5 transition-colors"
        title="Insert column before"
      >
        <Plus size={14} />
        <Columns size={12} className="-ml-0.5" />
      </button>
      <button
        onClick={() => editor.chain().focus().addColumnAfter().run()}
        className="p-1 rounded hover:bg-black/5 transition-colors"
        title="Insert column after"
      >
        <Columns size={12} />
        <Plus size={14} className="-ml-0.5" />
      </button>
      <div className="w-px h-4 bg-border mx-0.5" />
      <button
        onClick={() => editor.chain().focus().deleteRow().run()}
        className="p-1 rounded hover:bg-black/5 transition-colors"
        title="Delete row"
      >
        <Minus size={14} />
        <Rows size={12} className="-ml-0.5" />
      </button>
      <button
        onClick={() => editor.chain().focus().deleteColumn().run()}
        className="p-1 rounded hover:bg-black/5 transition-colors"
        title="Delete column"
      >
        <Minus size={14} />
        <Columns size={12} className="-ml-0.5" />
      </button>
      <div className="w-px h-4 bg-border mx-0.5" />
      <button
        onClick={() => editor.chain().focus().deleteTable().run()}
        className="p-1 rounded hover:bg-red-100 text-red-500 transition-colors"
        title="Delete table"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
