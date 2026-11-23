import { useState, useEffect, useLayoutEffect, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import {
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { AnimatedPresence } from "./AnimatedPresence";

interface TableContextMenuProps {
  editor: Editor;
}

interface MenuPanelProps {
  position: { x: number; y: number };
  setPosition: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  editor: Editor;
  onClose: () => void;
}

function MenuPanel({ position, setPosition, editor, onClose }: MenuPanelProps) {
  // Clamp the menu inside the viewport as soon as the DOM node is mounted.
  useLayoutEffect(() => {
    const el = document.querySelector('[data-testid="table-context-menu"]') as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const padding = 8;
    setPosition((prev) => ({
      x: Math.max(padding, Math.min(prev.x, window.innerWidth - rect.width - padding)),
      y: Math.max(padding, Math.min(prev.y, window.innerHeight - rect.height - padding)),
    }));
  }, [setPosition]);

  const exec = useCallback(
    (fn: () => boolean) => {
      fn();
      onClose();
      editor.commands.focus();
    },
    [editor, onClose],
  );

  return (
    <div
      data-testid="table-context-menu"
      className="fixed z-50 w-48 py-1.5 px-1 rounded-2xl glass-pop text-sm"
      style={{ top: position.y, left: position.x }}
      contentEditable={false}
    >
      <div className="glass-pop-section-label">Row</div>
      <button
        onClick={() => exec(() => editor.chain().focus().addRowBefore().run())}
        className="glass-pop-item"
      >
        <span className="glass-pop-icon">
          <ArrowUp size={14} />
        </span>
        Insert above
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().addRowAfter().run())}
        className="glass-pop-item"
      >
        <span className="glass-pop-icon">
          <ArrowDown size={14} />
        </span>
        Insert below
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().deleteRow().run())}
        className="glass-pop-item glass-pop-item-danger-hover"
      >
        <span className="glass-pop-icon">
          <Trash2 size={14} />
        </span>
        Delete row
      </button>

      <div className="glass-pop-divider" />

      <div className="glass-pop-section-label">Column</div>
      <button
        onClick={() => exec(() => editor.chain().focus().addColumnBefore().run())}
        className="glass-pop-item"
      >
        <span className="glass-pop-icon">
          <ArrowLeft size={14} />
        </span>
        Insert before
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().addColumnAfter().run())}
        className="glass-pop-item"
      >
        <span className="glass-pop-icon">
          <ArrowRight size={14} />
        </span>
        Insert after
      </button>
      <button
        onClick={() => exec(() => editor.chain().focus().deleteColumn().run())}
        className="glass-pop-item glass-pop-item-danger-hover"
      >
        <span className="glass-pop-icon">
          <Trash2 size={14} />
        </span>
        Delete column
      </button>

      <div className="glass-pop-divider" />

      <button
        onClick={() => exec(() => editor.chain().focus().deleteTable().run())}
        className="glass-pop-item glass-pop-item-danger"
      >
        <span className="glass-pop-icon">
          <Trash2 size={14} />
        </span>
        Delete table
      </button>
    </div>
  );
}

export function TableContextMenu({ editor }: TableContextMenuProps) {
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });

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

  return (
    <AnimatedPresence open={show} origin="top left">
      <MenuPanel
        position={position}
        setPosition={setPosition}
        editor={editor}
        onClose={() => setShow(false)}
      />
    </AnimatedPresence>
  );
}
