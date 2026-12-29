import { useEffect, useRef, type MutableRefObject } from "react";
import type { Editor } from "@tiptap/react";

export interface UseAppShortcutsOptions {
  editor: Editor | null;
  editorRef: MutableRefObject<Editor | null>;
  isMarkdownRef: MutableRefObject<boolean>;
  isLatexRef: MutableRefObject<boolean>;
  rawModeRef: MutableRefObject<boolean>;
  rawMode: boolean;
  zenMode: boolean;
  onExitZenMode: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onNewWindow: () => void;
  onNewFile: () => void | Promise<unknown>;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onSaveFileAs: () => void;
  onCloseWindow: () => void;
  onCloseAllWindows: () => void;
  onToggleSidebar: () => void;
  onToggleFindReplace: () => void;
  onToggleUniversalSearch: () => void;
  onToggleGrammarPanel: () => void;
  onToggleLatexPreview: () => void;
  onCompileLatex: () => void;
  onToggleRawMode: () => void;
  onToggleAiPanel: () => void;
  onToggleShortcutsHelp: () => void;
  onOpenSlashMenu: () => void;
  onToggleWordWrap: () => void;
  onTogglePresentMode: () => void;
}

/**
 * Resolve the list-item node type name ("listItem" for bullet/ordered,
 * "taskItem" for task lists) at the current selection, or null when the
 * cursor is not inside a list.
 */
function listItemTypeAt(ed: Editor): "listItem" | "taskItem" | null {
  const { $from } = ed.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === "listItem" || name === "taskItem") return name;
  }
  return null;
}

/**
 * Registers global CapyEdit keyboard shortcuts on `window` via a ref-stabilized
 * handler so the listener mounts once and always sees fresh state.
 */
export function useAppShortcuts(options: UseAppShortcutsOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const o = optionsRef.current;
      const mod = e.metaKey || e.ctrlKey;
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inFormField = tag === "INPUT" || tag === "TEXTAREA";

      if (o.zenMode && e.key === "Escape") {
        e.preventDefault();
        o.onExitZenMode();
        return;
      }

      // Zoom controls (Cmd/Ctrl + '=', '-', '0')
      if (mod) {
        if (e.key === "=" || e.key === "+") {
          e.preventDefault();
          o.onZoomIn();
          return;
        }
        if (e.key === "-") {
          e.preventDefault();
          o.onZoomOut();
          return;
        }
        if (e.key === "0") {
          e.preventDefault();
          o.onResetZoom();
          return;
        }
      }

      if (!inFormField && !e.defaultPrevented && mod && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        o.onUndo();
      } else if (
        !inFormField &&
        !e.defaultPrevented &&
        mod &&
        ((e.shiftKey && (e.key === "z" || e.key === "Z")) || e.key === "y" || e.key === "Y")
      ) {
        e.preventDefault();
        o.onRedo();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        o.onNewWindow();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void o.onNewFile();
      } else if (mod && e.key === "o") {
        e.preventDefault();
        o.onOpenFile();
      } else if (mod && e.key === "s") {
        e.preventDefault();
        if (e.shiftKey) o.onSaveFileAs();
        else o.onSaveFile();
      } else if (mod && !e.shiftKey && (e.key === "w" || e.key === "W")) {
        e.preventDefault();
        o.onCloseWindow();
      } else if (mod && !e.shiftKey && (e.key === "q" || e.key === "Q")) {
        e.preventDefault();
        o.onCloseAllWindows();
      } else if (mod && !e.shiftKey && !e.altKey && (e.key === "\\" || e.key.toLowerCase() === "e")) {
        e.preventDefault();
        o.onToggleSidebar();
      } else if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        o.onToggleFindReplace();
      } else if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        o.onToggleUniversalSearch();
      } else if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "g") {
        if ((o.isMarkdownRef.current && !o.rawModeRef.current) || o.isLatexRef.current) {
          e.preventDefault();
          o.onToggleGrammarPanel();
        }
      } else if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "l") {
        if (o.isLatexRef.current) {
          e.preventDefault();
          o.onToggleLatexPreview();
        }
      } else if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        if (o.isLatexRef.current) {
          e.preventDefault();
          o.onCompileLatex();
        }
      } else if (mod && e.shiftKey && e.key === "M") {
        e.preventDefault();
        o.onToggleRawMode();
      } else if (mod && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        o.onToggleAiPanel();
      } else if (mod && e.key === "?") {
        e.preventDefault();
        o.onToggleShortcutsHelp();
      } else if (mod && e.shiftKey && e.key === "/") {
        e.preventDefault();
        o.onToggleAiPanel();
      } else if (mod && !e.shiftKey && e.key === "/") {
        e.preventDefault();
        o.editorRef.current?.commands.focus();
        o.onOpenSlashMenu();
      } else if (
        !mod &&
        e.altKey &&
        !e.shiftKey &&
        (e.code === "KeyZ" || e.key.toLowerCase() === "z")
      ) {
        if (o.isLatexRef.current || o.rawModeRef.current || !o.isMarkdownRef.current) {
          e.preventDefault();
          o.onToggleWordWrap();
        }
      } else if (mod && e.shiftKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        o.onTogglePresentMode();
      }

      // Formatting shortcuts (WYSIWYG mode only)
      const ed = o.editor;
      if (mod && !o.rawMode && ed) {
        if (!e.shiftKey) {
          if (e.key === "0") { e.preventDefault(); ed.chain().focus().setParagraph().run(); }
          else if (e.key === "1") { e.preventDefault(); ed.chain().focus().toggleHeading({ level: 1 }).run(); }
          else if (e.key === "2") { e.preventDefault(); ed.chain().focus().toggleHeading({ level: 2 }).run(); }
          else if (e.key === "3") { e.preventDefault(); ed.chain().focus().toggleHeading({ level: 3 }).run(); }
          else if (e.key === "4") { e.preventDefault(); ed.chain().focus().toggleHeading({ level: 4 }).run(); }
          else if (e.key === ".") { e.preventDefault(); ed.chain().focus().toggleBulletList().run(); }
          else if (e.key === "]") {
            const itemType = listItemTypeAt(ed);
            if (itemType) {
              e.preventDefault();
              ed.chain().focus().sinkListItem(itemType).run();
            }
          } else if (e.key === "[") {
            const itemType = listItemTypeAt(ed);
            if (itemType) {
              e.preventDefault();
              ed.chain().focus().liftListItem(itemType).run();
            }
          }
        } else {
          if (e.key === "X" || e.key === "x") { e.preventDefault(); ed.chain().focus().toggleStrike().run(); }
          else if (e.key === "E" || e.key === "e") { e.preventDefault(); ed.chain().focus().toggleCode().run(); }
          else if (e.key === "Q" || e.key === "q") { e.preventDefault(); ed.chain().focus().toggleBlockquote().run(); }
          else if (e.key === "K" || e.key === "k") { e.preventDefault(); ed.chain().focus().toggleCodeBlock().run(); }
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}
