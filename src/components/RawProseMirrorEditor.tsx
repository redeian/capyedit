import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import Paragraph from "@tiptap/extension-paragraph";
import History from "@tiptap/extension-history";
import { forwardRef, useEffect, useRef } from "react";
import { moveLine } from "../lib/editorCommands";

interface RawProseMirrorEditorProps {
  content: string;
  onUpdate: (text: string) => void;
  onEditorReady?: (editor: Editor | null) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  initialScrollTop?: number;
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
  function RawProseMirrorEditor({ content, onUpdate, onEditorReady, scrollRef, initialScrollTop }, editorRef) {
    const isExternalChange = useRef(false);

    const editor = useEditor({
      extensions: [Document, Text, Paragraph, History],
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
          // ── Move line up/down: Cmd+ArrowUp / Cmd+ArrowDown ──
          if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
            if (event.key === "ArrowUp") {
              event.preventDefault();
              return moveLine(editor, "up");
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              return moveLine(editor, "down");
            }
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

    // Sync external content changes
    useEffect(() => {
      if (!editor) return;
      const currentText = docToText(editor);
      if (content !== currentText) {
        isExternalChange.current = true;
        editor.commands.setContent(textToDoc(content));
      }
    }, [content, editor]);

    if (!editor) {
      return null;
    }

    // Restore scroll position after editor is ready
    useEffect(() => {
      if (!editor || !scrollRef?.current || !initialScrollTop) return;
      const raf = requestAnimationFrame(() => {
        if (scrollRef.current && initialScrollTop > 0) {
          scrollRef.current.scrollTop = initialScrollTop;
        }
      });
      return () => cancelAnimationFrame(raf);
    }, [editor, initialScrollTop, scrollRef]);

    return (
      <div ref={scrollRef} className="flex-1 overflow-y-auto bg-bg-editor relative">
        <EditorContent editor={editor} />
      </div>
    );
  },
);
