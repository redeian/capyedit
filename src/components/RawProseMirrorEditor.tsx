import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import Paragraph from "@tiptap/extension-paragraph";
import { forwardRef, useEffect, useRef } from "react";
import { applySurgicalContent } from "../lib/surgicalDiff";
import { applyCursorAnchor, scrollToCursor, type CursorAnchor } from "../lib/cursor";

interface RawProseMirrorEditorProps {
  content: string;
  onUpdate: (text: string) => void;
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

    const editor = useEditor({
      extensions: [Document, Text, Paragraph],
      // Note: no History extension. Undo/redo is handled by the shared
      // document-level history in useFileOps (Option A), so it works seamlessly
      // across WYSIWYG/source mode switches. A native History here would keep a
      // second, incompatible undo stack that dies on mode switch.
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
            "prose prose-sm max-w-none focus:outline-none min-h-full px-8 py-6 font-mono text-sm leading-relaxed whitespace-pre",
        },
        handleKeyDown: (view, event) => {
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
    // surgically so undo/redo and mode switches only rewrite the changed
    // region instead of replacing the whole document.
    useEffect(() => {
      if (!editor) return;
      const currentText = docToText(editor);
      if (content !== currentText) {
        isExternalChange.current = true;
        applySurgicalContent(editor, content);
      }
    }, [content, editor]);

    // Restore the cursor after a mode switch / undo/redo.
    useEffect(() => {
      if (!editor || !initialAnchor) return;
      const applied = applyCursorAnchor(editor, initialAnchor);
      if (applied) scrollToCursor(editor, scrollRef);
      onAnchorApplied?.();
    }, [editor, initialAnchor, content, onAnchorApplied, scrollRef]);

    if (!editor) {
      return null;
    }

    // Restore scroll position after editor is ready (skip when restoring a
    // cursor anchor — scrolling to the cursor takes precedence).
    useEffect(() => {
      if (!editor || !scrollRef?.current || !initialScrollTop) return;
      if (initialAnchor) return;
      const raf = requestAnimationFrame(() => {
        if (scrollRef.current && initialScrollTop > 0) {
          scrollRef.current.scrollTop = initialScrollTop;
        }
      });
      return () => cancelAnimationFrame(raf);
    }, [editor, initialScrollTop, scrollRef, initialAnchor]);

    return (
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto bg-bg-editor relative"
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
