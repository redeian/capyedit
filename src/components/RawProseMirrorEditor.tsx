import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import Paragraph from "@tiptap/extension-paragraph";
import History from "@tiptap/extension-history";
import { forwardRef, useEffect, useRef } from "react";
import { RawMarkdownHighlight } from "../extensions/RawMarkdownHighlight";
import { applySurgicalContent } from "../lib/surgicalDiff";
import { applyCursorAnchor, scrollToCursor, type CursorAnchor } from "../lib/cursor";

interface RawProseMirrorEditorProps {
  content: string;
  onUpdate: (text: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
  /** Cursor anchor to restore after a mode switch. */
  initialAnchor?: CursorAnchor | null;
  onAnchorApplied?: () => void;
  zoom?: number;
}

function textToDoc(text: string): object {
  const lines = text.split("\n");
  return {
    type: "doc",
    content: lines.map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  };
}

function docToText(editor: Editor): string {
  return editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n");
}

export const RawProseMirrorEditor = forwardRef<Editor | null, RawProseMirrorEditorProps>(
  function RawProseMirrorEditor(
    {
      content,
      onUpdate,
      onUndo,
      onRedo,
      onEditorReady,
      scrollRef,
      initialScrollTop,
      initialAnchor,
      onAnchorApplied,
      zoom = 100,
    },
    editorRef,
  ) {
    const isExternalChange = useRef(false);
    const onUndoRef = useRef(onUndo);
    onUndoRef.current = onUndo;
    const onRedoRef = useRef(onRedo);
    onRedoRef.current = onRedo;

    const editor = useEditor({
      extensions: [
        Document,
        Text,
        Paragraph,
        History.configure({ depth: 200, newGroupDelay: 500 }),
        RawMarkdownHighlight,
      ],
      content: textToDoc(content),
      onUpdate: ({ editor: ed }) => {
        if (isExternalChange.current) {
          isExternalChange.current = false;
          return;
        }
        onUpdate(docToText(ed));
      },
      editorProps: {
        attributes: {
          class:
            "prose prose-sm max-w-[820px] mx-auto w-full focus:outline-none min-h-full px-10 pt-8 pb-24 font-mono text-[13.5px] leading-[1.7] whitespace-pre",
        },
        handleKeyDown: (view, event) => {
          const mod = event.metaKey || event.ctrlKey;
          const key = event.key.toLowerCase();
          if (mod && (key === "z" || key === "y")) {
            const isRedo = (key === "z" && event.shiftKey) || key === "y";
            if (isRedo && onRedoRef.current) {
              event.preventDefault();
              onRedoRef.current();
              return true;
            }
            if (!isRedo && onUndoRef.current) {
              event.preventDefault();
              onUndoRef.current();
              return true;
            }
            // No external handler supplied (standalone usage) — let History keymap run.
            return false;
          }

          // Tab inserts two spaces (indent); Shift-Tab removes up to two
          // leading spaces from the current line (outdent). Matches the
          // markdown indent size used by the editor.
          if (event.key === "Tab") {
            event.preventDefault();
            const { state, dispatch } = view;
            const { from, to } = state.selection;
            if (event.shiftKey) {
              const $from = state.doc.resolve(from);
              const lineStart = $from.start();
              const text = $from.parent.textContent;
              let n = 0;
              while (n < text.length && n < 2 && text[n] === " ") n++;
              if (n > 0) {
                dispatch(state.tr.delete(lineStart, lineStart + n));
              }
            } else {
              dispatch(state.tr.insertText("  ", from, to));
            }
            return true;
          }
          return false;
        },
      },
    });

    // Expose editor ref
    useEffect(() => {
      if (editorRef && "current" in editorRef) {
        (editorRef as React.MutableRefObject<Editor | null>).current = editor;
      }
      onEditorReady?.(editor);
      return () => {
        if (editorRef && "current" in editorRef) {
          (editorRef as React.MutableRefObject<Editor | null>).current = null;
        }
        onEditorReady?.(null);
      };
    }, [editor, editorRef, onEditorReady]);

    // Sync external content changes (without adding to undo history). Applied
    // surgically so undo/redo and cross-mode syncs only rewrite the changed
    // region instead of replacing the whole document.
    useEffect(() => {
      if (!editor) return;
      const currentText = docToText(editor);
      if (content !== currentText) {
        isExternalChange.current = true;
        try {
          applySurgicalContent(editor, content, { addToHistory: false, preventUpdate: true });
        } finally {
          isExternalChange.current = false;
        }
      }
    }, [content, editor]);

    // Restore the cursor after a mode switch.
    useEffect(() => {
      if (!editor || !initialAnchor) return;
      const applied = applyCursorAnchor(editor, initialAnchor);
      if (applied) scrollToCursor(editor, scrollRef);
      onAnchorApplied?.();
    }, [editor, initialAnchor, content, onAnchorApplied, scrollRef]);

    // Restore scroll position after editor is ready (skip when restoring a
    // cursor anchor — scrolling to the cursor takes precedence).
    const hadInitialAnchorRef = useRef(Boolean(initialAnchor));
    useEffect(() => {
      if (!editor || !scrollRef?.current || !initialScrollTop) return;
      if (initialAnchor || hadInitialAnchorRef.current) return;
      const raf = requestAnimationFrame(() => {
        if (scrollRef.current && initialScrollTop > 0) {
          scrollRef.current.scrollTop = initialScrollTop;
        }
      });
      return () => cancelAnimationFrame(raf);
    }, [editor, initialScrollTop, scrollRef, initialAnchor]);

    if (!editor) {
      return null;
    }

    return (
      <div
        ref={scrollRef}
        className="flex-1 overflow-auto bg-bg-editor relative"
      >
        <div
          data-testid="raw-zoom-wrapper"
          style={{
            zoom: zoom / 100,
            minHeight: "100%",
          }}
        >
          <EditorContent editor={editor} />
        </div>
      </div>
    );
  },
);
